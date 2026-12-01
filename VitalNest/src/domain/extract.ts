import type { Observation, QualitativeResult, ReportCategory } from './models.ts';

const aliases: Record<string, string> = {
  haemoglobin: 'Hemoglobin', hemoglobin: 'Hemoglobin', hgb: 'Hemoglobin', hb: 'Hemoglobin',
  'fasting blood glucose': 'Fasting glucose', 'fasting blood sugar': 'Fasting glucose',
  'glucose fasting': 'Fasting glucose', fbs: 'Fasting glucose',
  'blood glucose': 'Glucose', 'blood sugar': 'Glucose',
  'cholesterol total': 'Total cholesterol',
  'serum creatinine': 'Creatinine', 'platelet count': 'Platelets',
  'white blood cell count': 'WBC count', 'wbc count': 'WBC count',
  'red blood cell count': 'RBC count', 'rbc count': 'RBC count',
  'thyroid stimulating hormone': 'TSH',
};

export function canonicalTestName(name: string): string {
  const normalized = name.trim().replace(/\s+/g, ' ');
  return aliases[normalized.toLowerCase()] ?? normalized;
}

const num = '-?\\d+(?:,\\d{3})*(?:\\.\\d+)?';
const unit = '(?:%|(?:[xX×]\\s*)?(?:[\\d]+(?:\\^[\\d]+|[eE][+-]?[\\d]+|[⁰¹²³⁴⁵⁶⁷⁸⁹]+|[A-Za-z][\\d]+)?\\s*)?\\/?[a-zA-Zµμ]+(?:\\s*\\/\\s*[a-zA-Zµμ]+)?(?:\\^\\d)?)';
const resultPattern = new RegExp(`^\\s*([a-zA-Z][a-zA-Z0-9µμ\\s()#.,+\\-/%]*?[a-zA-Z)#])\\s*[:|]?\\s+(${num})\\s*(?:[HL]\\s+)?(?:[([][^)\\]]*[)\\]]\\s*)?(${unit})(?=\\s|$)\\s*(.*)$`, 'i');
const rangePattern = new RegExp(`^\\s*\\(?\\s*(?:ref(?:erence)?\\.?\\s*(?:range)?\\s*[:=]?\\s*)?(${num})\\s*[-–]\\s*(${num})\\s*\\)?`, 'i');
const unitlessPattern = new RegExp(`^\\s*([a-zA-Z][a-zA-Z0-9µμ\\s()#.,+\\-/%]*?[a-zA-Z)#])\\s+(${num})\\s*(?:[HL]\\s*)?(?:(${num})\\s*[-–]\\s*(${num}))?\\s*$`, 'i');
const excludedName = /^(?:patient|age|gender|sex|date|time|sample|specimen|reported|collection|collected|received|ordered|referr|doctor|physician|laboratory|lab|hospital|ip\b|op\b|id\b|mrn\b|accession|report|page|result|reference|method|test date|visit|voucher|vch\b)/i;
const invalidUnit = /^(?:to|low|high|normal|reference|range|h|l|years?|yrs?|months?|days?|male|female|am|pm)$/i;

export function needsUnitReview(unit: string): boolean {
  return /^10(?:\d{2,}|[a-df-z]\d+)\/[a-zµμ]+$/i.test(unit);
}

export function suggestUnitCorrection(unit: string): string | null {
  const match = /^10[47a](\d)\/([uµμ])l{1,2}$/i.exec(unit);
  return match ? `10^${match[1]}/${match[2]}L` : null;
}

export function extractObservations(text: string, makeId: () => string = () => crypto.randomUUID()): Observation[] {
  const result: Observation[] = [];
  const lines = text.split(/\r?\n/);
  let inResultTable = false;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (/\b(?:investigations?|analyte|test(?: name)?)\b/i.test(line) && /\b(?:results?|values?)\b/i.test(line)) {
      inResultTable = true;
      continue;
    }
    if (/^\s*(?:end of report|interpretation|comments|impression)\b/i.test(line)) inResultTable = false;
    const match = resultPattern.exec(line);
    if (!match) {
      const bare = inResultTable ? unitlessPattern.exec(line) : null;
      if (!bare || excludedName.test(bare[1].trim())) continue;
      const name = bare[1].trim().replace(/\s+/g, ' ');
      const value = Number(bare[2].replace(/,/g, ''));
      const low = bare[3] ? Number(bare[3].replace(/,/g, '')) : null;
      const high = bare[4] ? Number(bare[4].replace(/,/g, '')) : null;
      if (name.length > 100 || !Number.isFinite(value)) continue;
      result.push({
        id: makeId(), name: canonicalTestName(name), value, unit: '',
        referenceLow: low !== null && high !== null && low <= high ? low : null,
        referenceHigh: low !== null && high !== null && low <= high ? high : null,
      });
      continue;
    }
    let name = match[1].trim().replace(/\s+/g, ' ');
    let next = index + 1;
    while (next < lines.length && next <= index + 2 && !lines[next].trim()) next++;
    const continuation = lines[next]?.trim() ?? '';
    if (name.includes('(') && !name.includes(')') && /^[a-z ]{1,15}\)$/i.test(continuation)) name += ` ${continuation}`;
    else if (/^absolute /i.test(name) && /^count\s*#$/i.test(continuation)) name += ' COUNT #';
    const parsedUnit = match[3].replace(/\s/g, '');
    if (excludedName.test(name) || invalidUnit.test(parsedUnit) || name.length > 100) continue;
    const range = rangePattern.exec(match[4]);
    const value = Number(match[2].replace(/,/g, ''));
    const low = range ? Number(range[1].replace(/,/g, '')) : null;
    const high = range ? Number(range[2].replace(/,/g, '')) : null;
    if (!Number.isFinite(value)) continue;
    result.push({
      id: makeId(), name: canonicalTestName(name), value, unit: parsedUnit,
      referenceLow: low !== null && high !== null && Number.isFinite(low) && Number.isFinite(high) && low <= high ? low : null,
      referenceHigh: low !== null && high !== null && Number.isFinite(low) && Number.isFinite(high) && low <= high ? high : null,
    });
  }
  return result;
}

export function extractQualitativeResults(text: string, makeId: () => string = () => crypto.randomUUID()): QualitativeResult[] {
  const results: QualitativeResult[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^([a-z][a-z0-9\s()#.,+/%-]{1,100}?)\s{2,}(positive|negative|reactive|non[- ]reactive|detected|not detected)\s*$/i.exec(line);
    if (!match || excludedName.test(match[1].trim())) continue;
    results.push({ id: makeId(), name: match[1].trim().replace(/\s+/g, ' '), value: match[2], method: '' });
  }
  return results;
}

export function extractResultMethods(text: string): Map<string, string> {
  const methods = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const match = /^([a-z][a-z0-9\s()#.,+/%-]{1,100}?)\s+(-?\d[\d,.]*)\s+[([]([^)\]]{2,80})[)\]]/i.exec(line);
    if (!match || excludedName.test(match[1].trim())) continue;
    const name = match[1].trim().replace(/\s+/g, ' ');
    methods.set(canonicalTestName(name).toLowerCase(), match[3].trim());
  }
  return methods;
}

function parseDate(value: string): string | null {
  const match = /^(\d{1,4})[./-](\d{1,2})[./-](\d{2,4})$/.exec(value);
  if (!match) return null;
  if (match[1].length !== 4 && Number(match[1]) <= 12) return null;
  const [year, month, day] = match[1].length === 4
    ? [Number(match[1]), Number(match[2]), Number(match[3])]
    : [Number(match[3]), Number(match[2]), Number(match[1])];
  if (year < 1900 || year > 9999) return null;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso ? iso : null;
}

export function extractReportDetails(text: string): { date: string | null; title: string | null; laboratory: string | null; specimen: string; category: ReportCategory | null; notes: string } {
  const lines = text.split(/\r?\n/);
  let date: string | null = null;
  for (const label of [/collection\s*(?:date|dt(?:tm)?|time)?/i, /(?:test|sample|collected)\s*(?:date|on)?/i, /reported\s*(?:on|date)/i]) {
    for (const line of lines) {
      const position = line.search(label);
      if (position < 0) continue;
      const candidate = line.slice(position).match(/\b\d{1,4}[./-]\d{1,2}[./-]\d{2,4}\b/);
      if (candidate) date = parseDate(candidate[0]);
      if (date) break;
    }
    if (date) break;
  }
  const title = lines.map(line => line.trim()).find(line => /^(?:complete blood count|full blood count|lipid profile|thyroid (?:function|profile)|liver function (?:test|panel)|renal function (?:test|panel))$/i.test(line)) ?? null;
  const category: ReportCategory | null = title ? (/^thyroid\b/i.test(title) ? 'Thyroid' : 'Blood work') : null;
  const laboratory = lines.map(line => /^\s*(?:laboratory|lab|hospital|clinic)\s*(?:name)?\s*:\s*([a-z][a-z0-9 .&'/-]{1,149})\s*$/i.exec(line)?.[1]?.trim()).find(Boolean) ?? null;
  const notes: string[] = [];
  let specimenName = '';
  for (const line of lines) {
    const specimen = /^\s*(?:sample|specimen)\s*(?:type)?\s*:\s*([a-z][a-z /-]{1,70})\s*$/i.exec(line);
    if (specimen) { specimenName ||= specimen[1].trim(); notes.push(`Specimen: ${specimen[1].trim()}`); }
    const method = /^([a-z][a-z0-9\s()#.,+/%-]{1,100}?)\s+(-?\d[\d,.]*)\s+[([]([^)\]]{2,80})[)\]]/i.exec(line);
    if (method && !excludedName.test(method[1].trim())) notes.push(`Method - ${method[1].trim()}: ${method[3].trim()}`);
    const qualitative = /^([a-z][a-z0-9\s()#.,+/%-]{1,100}?)\s{2,}(positive|negative|reactive|non[- ]reactive|detected|not detected)\b/i.exec(line);
    if (qualitative && !excludedName.test(qualitative[1].trim())) notes.push(`${qualitative[1].trim()}: ${qualitative[2]}`);
  }
  return { date, title, laboratory, specimen: specimenName, category, notes: [...new Set(notes)].join('\n') };
}
