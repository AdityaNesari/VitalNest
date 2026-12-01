import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReportService } from './report-service.ts';
import { DemoReportRepository } from '../infrastructure/demo.ts';
import type { ReportDraft } from '../domain/models.ts';

const draft: ReportDraft = {
  title: '  A lab report  ', date: '2026-11-01', laboratory: ' Local lab ', category: 'General', notes: ' A note ',
  observations: [{ id: 'value', name: ' Glucose ', value: 95, unit: ' mg/dL ', referenceLow: null, referenceHigh: null }],
};

test('save validates first, normalizes values, and persists only approved structured fields', async () => {
  const repository = new DemoReportRepository();
  const service = new ReportService(repository);
  const untrusted = { ...draft, image: 'private photo', rawText: 'private OCR', observations: [{ ...draft.observations[0], image: 'photo' }] };
  const saved = await service.save(untrusted);
  assert.equal(saved.title, 'A lab report');
  assert.equal(saved.observations[0].unit, 'mg/dL');
  assert.equal('image' in saved, false);
  assert.equal('rawText' in saved, false);
  assert.equal('image' in saved.observations[0], false);
  const count = (await service.list()).length;
  assert.throws(() => service.save({ ...draft, observations: [] }), /at least one/);
  assert.equal((await service.list()).length, count);
  assert.ok((await service.list()).some(report => report.id === saved.id));
});

test('demo mutations do not leak across repositories and returned records are isolated', async () => {
  const first = new DemoReportRepository(), second = new DemoReportRepository();
  const originalCount = (await second.list()).length;
  const report = await new ReportService(first).save(draft);
  report.title = 'Changed outside repository';
  assert.notEqual((await first.list()).find(item => item.id === report.id)?.title, report.title);
  assert.equal((await second.list()).length, originalCount);
  await first.remove(report.id);
  assert.equal((await first.list()).length, originalCount);
  await assert.rejects(() => first.remove(report.id), /no longer exists/);
});

test('editing validates and updates the same report without retaining unrelated fields', async () => {
  const repository = new DemoReportRepository();
  const service = new ReportService(repository);
  const created = await service.save(draft);
  const revised = { ...draft, title: ' Revised ', rawText: 'private', observations: [{ ...draft.observations[0], value: 110 }] };
  const updated = await service.update(created.id, revised);
  assert.equal(updated.id, created.id);
  assert.equal(updated.createdAt, created.createdAt);
  assert.equal(updated.title, 'Revised');
  assert.equal(updated.observations[0].value, 110);
  assert.equal('rawText' in updated, false);
  assert.throws(() => service.update(created.id, { ...draft, observations: [] }), /at least one/);
  assert.equal((await service.list()).find(item => item.id === created.id)?.title, 'Revised');
  await repository.remove(created.id);
  await assert.rejects(() => service.update(created.id, draft), /no longer exists/);
});

test('qualitative and specimen details survive save and edit without retaining extra data', async () => {
  const service = new ReportService(new DemoReportRepository());
  const qualitative = { id: 'q', name: ' Culture ', value: ' Negative ', method: ' PCR ', image: 'private' };
  const saved = await service.save({ ...draft, specimen: ' Blood ', observations: [], qualitativeResults: [qualitative] });
  assert.equal(saved.specimen, 'Blood');
  assert.deepEqual(saved.qualitativeResults, [{ id: 'q', name: 'Culture', value: 'Negative', method: 'PCR' }]);
  const updated = await service.update(saved.id, { ...saved, observations: [{ ...draft.observations[0], method: ' Method A ' }] });
  assert.equal(updated.observations[0].method, 'Method A');
  assert.equal(updated.qualitativeResults?.[0].value, 'Negative');
});
