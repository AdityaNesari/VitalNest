import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { improveReferenceRanges, pdfTextLines, validateDocument } from './ocr.ts';
import { extractObservations } from '../domain/extract.ts';

test('extracts numeric results from a multi-page PDF with separate text columns', async () => {
  const source = new jsPDF();
  source.text('Glucose', 15, 30);
  source.text('95', 95, 30);
  source.text('mg/dL', 120, 30);
  source.text('70 - 99', 155, 30);
  source.addPage();
  source.text('Hemoglobin 13.8 g/dL 12 - 16', 15, 30);
  const loadingTask = getDocument({ data: new Uint8Array(source.output('arraybuffer')), useSystemFonts: true });
  try {
    const pdf = await loadingTask.promise;
    const rows = [];
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();
      const items = content.items.filter(item => 'str' in item);
      rows.push(...extractObservations(pdfTextLines(items)));
      page.cleanup();
    }
    assert.deepEqual(rows.map(row => [row.name, row.value, row.unit, row.referenceLow, row.referenceHigh]), [
      ['Glucose', 95, 'mg/dL', 70, 99],
      ['Hemoglobin', 13.8, 'g/dL', 12, 16],
    ]);
  } finally {
    await loadingTask.destroy();
  }
});

test('document validation rejects empty, unsupported and oversized files', () => {
  assert.doesNotThrow(() => validateDocument(new File(['%PDF'], 'report.pdf', { type: 'application/pdf' })));
  assert.throws(() => validateDocument(new File([], 'empty.pdf', { type: 'application/pdf' })), /empty/);
  assert.throws(() => validateDocument(new File(['x'], 'report.txt', { type: 'text/plain' })), /PDF/);
  assert.throws(() => validateDocument(new File([new Uint8Array(15 * 1024 * 1024 + 1)], 'big.pdf', { type: 'application/pdf' })), /15 MB/);
});

test('a spatially matched second OCR reading can suggest clearer decimal ranges', () => {
  const source = [
    'Analyte A 4.6 1073/uL 20-7.0',
    'Analyte B 0.9 1073/uL 10-30',
    'Analyte C 3.05 1076/uL 3.80-4.80',
    'Analyte D 0.2 1073/uL 0.0-05',
  ];
  const box = (y: number) => ({ x0: 0, x1: 500, y0: y, y1: y + 20 });
  const lines = source.map((text, index) => ({
    text, bbox: box(index * 30), words: [{ text: index === 2 ? '1076/uL' : '1073/uL', bbox: box(index * 30) }],
  }));
  const reread = ['2.0-7.0', '1.0-3.0', '32.80-4.80', '0.0-0.5'].map((text, index) => ({
    text, bbox: box(index * 30), words: [],
  }));
  const result = improveReferenceRanges(source.join('\n'), lines, reread, 0).split('\n');
  assert.deepEqual(result, [
    'Analyte A 4.6 1073/uL 2.0-7.0',
    'Analyte B 0.9 1073/uL 1.0-3.0',
    source[2],
    'Analyte D 0.2 1073/uL 0.0-0.5',
  ]);
});

test('does not replace ranges with ambiguous, unmatched or less explicit OCR readings', () => {
  const text = 'Analyte 2 mg/dL 10-30';
  const box = (y: number) => ({ x0: 0, x1: 100, y0: y, y1: y + 20 });
  const lines = [{ text, bbox: box(20), words: [{ text: 'mg/dL', bbox: box(20) }] }];
  const candidate = (value: string, y: number) => ({ text: value, bbox: box(y), words: [] });
  assert.equal(improveReferenceRanges(text, lines, [candidate('2-3', 20)], 0), text);
  assert.equal(improveReferenceRanges(text, lines, [candidate('1.0-3.0', 100)], 0), text);
  assert.equal(improveReferenceRanges(text, lines, [candidate('1.0-3.0', 20), candidate('1.0-3.0', 21)], 0), text);
  assert.equal(improveReferenceRanges(text, lines, [candidate('1.0-3.0 extra', 20)], 0), text);
});
