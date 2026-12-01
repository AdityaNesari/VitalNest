import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterReports, latestMetrics, metricKey, metricSeries, rangeStatus, reportStatus, validateDraft } from './health.ts';
import { extractObservations, extractQualitativeResults, extractReportDetails, extractResultMethods, needsUnitReview, suggestUnitCorrection } from './extract.ts';
import type { MedicalReport, Observation, ReportDraft } from './models.ts';

const item: Observation = { id: '1', name: 'Glucose', value: 95, unit: 'mg/dL', referenceLow: 70, referenceHigh: 100 };
const draft: ReportDraft = { title: 'Blood test', date: '2026-03-01', laboratory: 'Lab', category: 'Blood work', notes: '', observations: [item] };
const report: MedicalReport = { ...draft, id: 'report-1', createdAt: '2026-03-01T10:00:00Z' };

test('range boundaries are inclusive; absent limits are not treated as normal', () => {
  assert.equal(rangeStatus({ ...item, value: 70 }), 'in-range');
  assert.equal(rangeStatus({ ...item, value: 100 }), 'in-range');
  assert.equal(rangeStatus({ ...item, value: 101 }), 'high');
  assert.equal(rangeStatus({ ...item, value: 69 }), 'low');
  assert.equal(rangeStatus({ ...item, referenceHigh: null, referenceLow: null }), 'unknown');
  assert.equal(rangeStatus({ ...item, referenceLow: null, value: 99 }), 'in-range');
  assert.equal(reportStatus({ ...report, observations: [item, { ...item, referenceHigh: null, referenceLow: null }] }), 'unknown');
});

test('draft validation rejects missing results, invalid dates, reversed limits, and non-finite numbers', () => {
  assert.doesNotThrow(() => validateDraft(draft));
  assert.throws(() => validateDraft({ ...draft, observations: [] }), /at least one/);
  assert.throws(() => validateDraft({ ...draft, date: '2026-02-30' }), /valid test date/);
  assert.throws(() => validateDraft({ ...draft, date: '1899-12-31' }), /valid test date/);
  assert.throws(() => validateDraft({ ...draft, observations: [{ ...item, value: NaN }] }), /valid numbers/);
  assert.throws(() => validateDraft({ ...draft, observations: [{ ...item, referenceLow: 200 }] }), /lower reference/);
  assert.throws(() => validateDraft({ ...draft, observations: [{ ...item, unit: '' }] }), /name and unit/);
});

test('series are chronological and never combine different units', () => {
  const older = { ...report, id: 'older', date: '2025-01-01', observations: [{ ...item, value: 105 }] };
  const differentUnit = { ...report, id: 'other', date: '2026-04-01', observations: [{ ...item, value: 5.2, unit: 'mmol/L' }] };
  const series = metricSeries([report, differentUnit, older], metricKey(item));
  assert.deepEqual(series.map(point => point.value), [105, 95]);
  assert.equal(latestMetrics([older, report, differentUnit]).length, 2);
  assert.equal(latestMetrics([older, report])[0].value, 95);
  assert.notEqual(metricKey({ name: 'TSH', unit: 'mIU/L' }), metricKey({ name: 'TSH', unit: 'MIU/L' }));
});

test('confirmed alternative names affect only comparisons with the same unit', () => {
  const alternate = { ...report, id: 'alternate', date: '2025-01-01', laboratory: 'Second lab', observations: [{ ...item, name: 'Fasting glucose', value: 100 }] };
  const otherUnit = { ...report, id: 'other-unit', observations: [{ ...item, name: 'Fasting glucose', unit: 'mmol/L', value: 5 }] };
  assert.equal(metricSeries([report, alternate, otherUnit], metricKey(item)).length, 1);
  const combined = metricSeries([report, alternate, otherUnit], metricKey(item), ['Fasting glucose']);
  assert.deepEqual(combined.map(point => point.value), [100, 95]);
  assert.equal(combined[0].laboratory, 'Second lab');
  assert.equal(alternate.observations[0].name, 'Fasting glucose');
});

test('qualitative-only reports require a name and value and are not classified as in range', () => {
  const qualitative = { id: 'q', name: 'Culture', value: 'Negative', method: 'PCR' };
  const mixed = { ...draft, observations: [], specimen: 'Blood', qualitativeResults: [qualitative] };
  assert.doesNotThrow(() => validateDraft(mixed));
  assert.throws(() => validateDraft({ ...mixed, qualitativeResults: [{ ...qualitative, value: ' ' }] }), /test name and result/);
  assert.equal(reportStatus({ ...report, qualitativeResults: [qualitative] }), 'unknown');
  assert.equal(filterReports([{ ...report, ...mixed }], { query: '', category: '', status: '', test: 'culture', from: '', to: '' }).length, 1);
});

test('extracts conservative qualitative rows, specimen and numeric test methods for review', () => {
  const text = 'Sample Type: Whole Blood EDTA\nHemoglobin 8.6 (Method A) g/dL 12 - 15\nHepatitis B  Negative\nPatient  Negative';
  assert.equal(extractReportDetails(text).specimen, 'Whole Blood EDTA');
  assert.equal(extractResultMethods(text).get('hemoglobin'), 'Method A');
  assert.deepEqual(extractQualitativeResults(text, () => 'q'), [{ id: 'q', name: 'Hepatitis B', value: 'Negative', method: '' }]);
});

test('filters reports by exact test name and inclusive date range alongside existing filters', () => {
  const older = { ...report, id: 'older', date: '2025-01-01', observations: [{ ...item, name: 'Glucose fasting' }] };
  const later = { ...report, id: 'later', date: '2026-04-01' };
  const filters = { query: '', category: '', status: '', test: 'glucose', from: '2026-03-01', to: '2026-03-01' };
  assert.deepEqual(filterReports([older, report, later], filters).map(row => row.id), ['report-1']);
  assert.deepEqual(filterReports([older, report, later], { ...filters, from: '', to: '' }).map(row => row.id), ['report-1', 'later']);
  assert.deepEqual(filterReports([report], { ...filters, category: 'Thyroid' }), []);
});

test('OCR extracts explicit units and ranges without interpreting unrelated patient numbers', () => {
  const observations = extractObservations('Patient ID: 12345\nHemoglobin 13.8 g/dL 12.0 - 16.0\nFasting glucose: 102 mg/dL (70-99)\nTSH 2.4 mIU/L\nAge 30', () => 'test');
  assert.equal(observations.length, 3);
  assert.deepEqual(observations[0], { id: 'test', name: 'Hemoglobin', value: 13.8, unit: 'g/dL', referenceLow: 12, referenceHigh: 16 });
  assert.equal(observations[1].name, 'Fasting glucose');
  assert.equal(observations[1].referenceHigh, 99);
  assert.equal(observations[2].referenceLow, null);
});

test('OCR leaves ambiguous or nonnumeric rows for manual entry', () => {
  assert.deepEqual(extractObservations('Hemoglobin 12.0 - 16.0\nGlucose <5 mg/dL\nTSH 3.2 normal\nHemoglobin positive\nPatient hemoglobin 13 g/dL'), []);
  const [platelets, parsed] = extractObservations('Platelets 250,000 /uL\nHemoglobin 14 g/dL 16 - 12', () => 'test');
  assert.equal(platelets.value, 250000);
  assert.equal(parsed.name, 'Hemoglobin');
  assert.equal(parsed.referenceLow, null);
});

test('extracts arbitrary numeric tests from multi-column rows with method and a range', () => {
  const text = `HAEMOGLOBIN 8.6 [Cyanmethaemoglobin) g/dL 12.0 - 15.0
WHITE BLOOD CELL COUNT 6.2 (Electrical Impedance) 10^3/uL 4.0 - 10.0
NEUTROPHILS 74 % 40 - 75
ABSOLUTE MONOCYTE COUNT 0.4 10^3/uL 0.2 - 1.0
NUCLEATED RBCs 0.0 %
Patient Age 62 years
Sample No 12345`;
  const rows = extractObservations(text, () => 'test');
  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map(row => row.name), ['Hemoglobin', 'WBC count', 'NEUTROPHILS', 'ABSOLUTE MONOCYTE COUNT', 'NUCLEATED RBCs']);
  assert.equal(rows[1].unit, '10^3/uL');
  assert.equal(rows[3].referenceHigh, 1);
  assert.equal(rows[4].referenceLow, null);
});

test('extracts labelled report dates, methods and specimen without assuming ambiguous dates', () => {
  const details = extractReportDetails('COMPLETE BLOOD COUNT\nLaboratory: Example Lab\nSample Type: Whole Blood EDTA\nCollection DtTm : 29/11/2026 03:36 PM\nHemoglobin 8.6 (Method A) g/dL 12 - 15\nHepatitis B  Negative');
  assert.equal(details.title, 'COMPLETE BLOOD COUNT');
  assert.equal(details.category, 'Blood work');
  assert.equal(details.date, '2026-11-29');
  assert.equal(details.laboratory, 'Example Lab');
  assert.match(details.notes, /Specimen: Whole Blood EDTA/);
  assert.match(details.notes, /Method - Hemoglobin: Method A/);
  assert.match(details.notes, /Hepatitis B: Negative/);
  assert.equal(extractReportDetails('Collection Date: 01/02/2026').date, null);
  assert.equal(extractReportDetails('Reported On: 2026-02-01').date, '2026-02-01');
  assert.equal(extractReportDetails('Date of birth: 29/11/2000').date, null);
  assert.equal(extractReportDetails('THYROID PROFILE').category, 'Thyroid');
  assert.equal(extractReportDetails('Other report').category, null);
});

test('only interprets unitless numeric rows inside a recognized results table', () => {
  const rows = extractObservations('Age 29\nInvestigations  Result  Reference Range\nCustom analyte 42  10 - 50\nOther result 1.2\nEnd of report\nAnother number 44', () => 'test');
  assert.deepEqual(rows.map(row => [row.name, row.value, row.unit, row.referenceLow, row.referenceHigh]), [
    ['Custom analyte', 42, '', 10, 50],
    ['Other result', 1.2, '', null, null],
  ]);
});
test('ambiguous OCR exponents require unit review', () => {
  for (const unit of ['1073/uL', '1043/ulL', '10A3/uL']) assert.equal(needsUnitReview(unit), true);
  for (const unit of ['10^3/uL', '10e3/uL', 'mg/dL', '%']) assert.equal(needsUnitReview(unit), false);
});

test('suggests only narrowly recognizable OCR exponent corrections', () => {
  assert.equal(suggestUnitCorrection('1076/uL'), '10^6/uL');
  assert.equal(suggestUnitCorrection('1043/ulL'), '10^3/uL');
  assert.equal(suggestUnitCorrection('10A3/µL'), '10^3/µL');
  assert.equal(suggestUnitCorrection('1073/pL'), null);
  assert.equal(suggestUnitCorrection('10123/uL'), null);
  assert.equal(suggestUnitCorrection('10^3/uL'), null);
});

test('retains scientific units and wrapped names across empty OCR lines', () => {
  const rows = extractObservations('WBC 6.2 ×10³/µL 4 - 10\nAbsolute neutrophil 4.6 10^3/uL 2 - 7\n\nCOUNT #\nRed cell Distribution Width (R 16.3 % 11.6 - 14\n\nDW)', () => 'test');
  assert.equal(rows[0].unit, '×10³/µL');
  assert.equal(rows[1].name, 'Absolute neutrophil COUNT #');
  assert.equal(rows[2].name, 'Red cell Distribution Width (R DW)');
});
