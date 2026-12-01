import type { MedicalReport, Observation, RangeStatus, ReportDraft } from './models.ts';
import { reportCategories } from './models.ts';

export function rangeStatus(item: Observation): RangeStatus {
  if (item.referenceLow !== null && item.value < item.referenceLow) return 'low';
  if (item.referenceHigh !== null && item.value > item.referenceHigh) return 'high';
  if (item.referenceLow === null && item.referenceHigh === null) return 'unknown';
  return 'in-range';
}

export function reportStatus(report: MedicalReport): RangeStatus {
  const statuses = report.observations.map(rangeStatus);
  if (statuses.includes('high')) return 'high';
  if (statuses.includes('low')) return 'low';
  if (statuses.includes('unknown') || !statuses.length || (report.qualitativeResults?.length ?? 0) > 0) return 'unknown';
  return 'in-range';
}

export function validateDraft(draft: ReportDraft): void {
  if (!draft.title.trim()) throw new Error('Please enter a report title.');
  if (draft.title.length > 150 || draft.laboratory.length > 150 || draft.notes.length > 3000 || (draft.specimen?.length ?? 0) > 150) {
    throw new Error('Keep titles and lab names under 150 characters and notes under 3,000.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || draft.date < '1900-01-01' ||
      !Number.isFinite(Date.parse(draft.date)) ||
      new Date(draft.date).toISOString().slice(0, 10) !== draft.date) {
    throw new Error('Please enter a valid test date.');
  }
  if (!reportCategories.includes(draft.category)) throw new Error('Choose a valid report category.');
  const qualitative = draft.qualitativeResults ?? [];
  if (!draft.observations.length && !qualitative.length) throw new Error('Add at least one test result before saving.');
  if (draft.observations.length + qualitative.length > 100) throw new Error('A report can contain up to 100 results.');
  for (const item of draft.observations) {
    if (!item.name.trim() || !item.unit.trim()) throw new Error('Every result needs a test name and unit.');
    if (item.name.length > 100 || item.unit.length > 40) throw new Error('Test names or units are too long.');
    if ((item.method?.length ?? 0) > 150) throw new Error('Methods must be 150 characters or less.');
    if (![item.value, item.referenceLow, item.referenceHigh].every(v => v === null || Number.isFinite(v))) {
      throw new Error('Result values and reference limits must be valid numbers.');
    }
    if (item.referenceLow !== null && item.referenceHigh !== null && item.referenceLow > item.referenceHigh) {
      throw new Error(`The lower reference limit for ${item.name} must not exceed the upper limit.`);
    }
  }
  for (const item of qualitative) {
    if (!item.name.trim() || !item.value.trim()) throw new Error('Every qualitative result needs a test name and result.');
    if (item.name.length > 100 || item.value.length > 200 || item.method.length > 150) throw new Error('Qualitative result details are too long.');
  }
}

export function sortReports(reports: MedicalReport[]): MedicalReport[] {
  return [...reports].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export function filterReports(reports: MedicalReport[], filters: { query: string; category: string; status: string; test: string; from: string; to: string }): MedicalReport[] {
  const test = filters.test.trim().toLowerCase();
  return reports.filter(report => {
    const text = `${report.title} ${report.laboratory} ${report.category} ${[...report.observations, ...(report.qualitativeResults ?? [])].map(item => item.name).join(' ')}`.toLowerCase();
    return text.includes(filters.query.toLowerCase()) &&
      (!filters.category || report.category === filters.category) &&
      (!filters.status || (filters.status === 'review' ? ['high', 'low'].includes(reportStatus(report)) : reportStatus(report) === filters.status)) &&
      (!test || [...report.observations, ...(report.qualitativeResults ?? [])].some(item => item.name.trim().toLowerCase() === test)) &&
      (!filters.from || report.date >= filters.from) && (!filters.to || report.date <= filters.to);
  });
}

export function metricKey(item: Pick<Observation, 'name' | 'unit'>): string {
  return `${item.name.trim().toLowerCase()}::${item.unit.trim()}`;
}

export function metricSeries(reports: MedicalReport[], key: string, additionalNames: string[] = []) {
  const selected = reports.flatMap(report => report.observations).find(item => metricKey(item) === key);
  const keys = new Set([key, ...(selected ? additionalNames.map(name => metricKey({ name, unit: selected.unit })) : [])]);
  return [...reports].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .flatMap(report => report.observations
      .filter(item => keys.has(metricKey(item)))
      .map(item => ({ ...item, date: report.date, reportId: report.id, reportTitle: report.title, laboratory: report.laboratory })));
}

export function latestMetrics(reports: MedicalReport[]): Observation[] {
  const seen = new Map<string, Observation>();
  for (const report of sortReports(reports)) {
    for (const item of report.observations) {
      if (!seen.has(metricKey(item))) seen.set(metricKey(item), item);
    }
  }
  return [...seen.values()];
}

export function formatDate(date: string, short = false): string {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', ...(short ? {} : { year: 'numeric' }) })
    .format(new Date(`${date}T12:00:00`));
}

export function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
