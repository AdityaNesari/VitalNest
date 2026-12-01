import type { MedicalReport } from '../domain/models.ts';

export function createReportExport(reports: MedicalReport[]): string {
  if (!reports.length) throw new Error('There are no reports to export.');
  return JSON.stringify({
    format: 'vitalnest-reports',
    version: 1,
    exportedAt: new Date().toISOString(),
    reports: reports.map(report => ({
      id: report.id, title: report.title, date: report.date, laboratory: report.laboratory,
      category: report.category, notes: report.notes, specimen: report.specimen ?? '', createdAt: report.createdAt,
      observations: report.observations.map(item => ({
        id: item.id, name: item.name, value: item.value, unit: item.unit,
        referenceLow: item.referenceLow, referenceHigh: item.referenceHigh, method: item.method ?? '',
      })),
      qualitativeResults: (report.qualitativeResults ?? []).map(item => ({
        id: item.id, name: item.name, value: item.value, method: item.method,
      })),
    })),
  }, null, 2);
}

export function downloadReportExport(reports: MedicalReport[]): void {
  const url = URL.createObjectURL(new Blob([createReportExport(reports)], { type: 'application/json' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vitalnest-reports.json';
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
