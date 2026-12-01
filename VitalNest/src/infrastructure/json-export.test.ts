import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReportExport } from './json-export.ts';
import type { MedicalReport } from '../domain/models.ts';

test('JSON export contains structured report data but excludes unapproved fields', () => {
  const report: MedicalReport = {
    id: 'r', title: 'Example', date: '2026-01-01', createdAt: '2026-01-01T00:00:00Z',
    category: 'General', laboratory: 'Lab', notes: '', specimen: 'Blood',
    observations: [{ id: 'n', name: 'Glucose', value: 95, unit: 'mg/dL', referenceLow: null, referenceHigh: null, method: 'Test' }],
    qualitativeResults: [{ id: 'q', name: 'Culture', value: 'Negative', method: '' }],
  };
  const untrusted = { ...report, rawText: 'private', image: 'private' };
  const json = createReportExport([untrusted]);
  const result = JSON.parse(json);
  assert.equal(result.format, 'vitalnest-reports');
  assert.equal(result.version, 1);
  assert.equal(result.reports[0].qualitativeResults[0].value, 'Negative');
  assert.equal(result.reports[0].observations[0].method, 'Test');
  assert.equal(result.reports[0].specimen, 'Blood');
  assert.equal(json.includes('private'), false);
  assert.throws(() => createReportExport([]), /no reports/i);
});
