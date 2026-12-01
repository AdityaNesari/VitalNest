import { createWorker, PSM } from 'tesseract.js';
import type { Worker } from 'tesseract.js';
import { extractObservations } from '../domain/extract.ts';

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const maxPixels = 25_000_000;
const maxPages = 20;

export function validateDocument(file: File) {
  if (!imageTypes.has(file.type) && file.type !== 'application/pdf') throw new Error('Choose a JPG, PNG, WebP, or PDF file.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Please use a file smaller than 15 MB.');
  if (file.size === 0) throw new Error('This file is empty. Please choose another one.');
}

type PdfTextItem = { str: string; transform: number[]; width: number; height: number };

// Keep words on the same baseline together and preserve wide gaps between columns.
export function pdfTextLines(items: PdfTextItem[]): string {
  const rows: { y: number; height: number; items: PdfTextItem[] }[] = [];
  for (const item of items.filter(item => item.str.trim())) {
    const y = item.transform[5];
    const height = Math.abs(item.height) || Math.abs(item.transform[3]) || 10;
    const row = rows.find(row => Math.abs(row.y - y) <= Math.min(row.height, height) * 0.4);
    if (row) row.items.push(item);
    else rows.push({ y, height, items: [item] });
  }
  return rows.sort((a, b) => b.y - a.y).map(row => {
    let text = '', end = -Infinity;
    for (const item of row.items.sort((a, b) => a.transform[4] - b.transform[4])) {
      const gap = item.transform[4] - end;
      if (text && !/\s$/.test(text) && !/^\s/.test(item.str)) text += gap > row.height * 1.1 ? '  ' : ' ';
      text += item.str;
      end = item.transform[4] + item.width;
    }
    return text.trim();
  }).join('\n');
}

type Box = { x0: number; y0: number; x1: number; y1: number };
type OcrLine = { text: string; bbox: Box; words: { text: string; bbox: Box }[] };

function referenceColumn(lines: OcrLine[]): { x: number; top: number; bottom: number } | null {
  const rows: { x: number; top: number; bottom: number; height: number }[] = [];
  for (const line of lines) {
    const observation = extractObservations(line.text, () => '')[0];
    if (!observation) continue;
    const unitIndex = line.words.findIndex(word => word.text.replace(/\s/g, '') === observation.unit);
    const following = line.words[unitIndex + 1];
    if (unitIndex < 0 || !following || !/^[([]?-?\d/.test(following.text.trim())) continue;
    rows.push({ x: following.bbox.x0, top: line.bbox.y0, bottom: line.bbox.y1, height: line.bbox.y1 - line.bbox.y0 });
  }
  if (rows.length < 3) return null;
  const middle = Math.floor(rows.length / 2);
  const x = rows.map(row => row.x).sort((a, b) => a - b)[middle];
  const height = rows.map(row => row.height).sort((a, b) => a - b)[middle];
  return { x: Math.max(0, Math.floor(x - height * 1.5)), top: Math.max(0, Math.floor(Math.min(...rows.map(row => row.top)) - height * 2)), bottom: Math.ceil(Math.max(...rows.map(row => row.bottom)) + height * 2) };
}

export function improveReferenceRanges(text: string, lines: OcrLine[], reread: OcrLine[], top: number): string {
  const source = text.split('\n');
  let searchFrom = 0;
  for (const line of lines) {
    const lineText = line.text.trim();
    const sourceIndex = source.findIndex((value, index) => index >= searchFrom && value.trim() === lineText);
    if (sourceIndex < 0) continue;
    searchFrom = sourceIndex + 1;
    const original = extractObservations(lineText, () => '')[0];
    if (!original) continue;
    const unitWord = line.words.find(word => word.text.replace(/\s/g, '') === original.unit);
    const unitPosition = unitWord ? source[sourceIndex].lastIndexOf(unitWord.text.trim()) : -1;
    if (unitPosition < 0 || !unitWord) continue;
    const endOfUnit = unitPosition + unitWord.text.trim().length;
    const originalRange = source[sourceIndex].slice(endOfUnit);
    if (!/^\s*-?\d+(?:\.\d+)?\s*[-–]\s*-?\d+(?:\.\d+)?\s*$/.test(originalRange)) continue;
    const center = (line.bbox.y0 + line.bbox.y1) / 2;
    const candidates = reread.filter(candidate => {
      const candidateCenter = (candidate.bbox.y0 + candidate.bbox.y1) / 2 + top;
      return Math.abs(center - candidateCenter) <= (line.bbox.y1 - line.bbox.y0) * 0.8;
    });
    if (candidates.length !== 1) continue;
    const range = candidates[0].text.trim();
    if (!/^-?\d+(?:\.\d+)?\s*[-–]\s*-?\d+(?:\.\d+)?$/.test(range)) continue;
    const alternative = extractObservations(`Analyte 1 mg/dL ${range}`, () => '')[0];
    if (!alternative || alternative.referenceLow === null || alternative.referenceHigh === null) continue;
    if (original.referenceLow === alternative.referenceLow && original.referenceHigh === alternative.referenceHigh) continue;
    const originalDecimals = (originalRange.match(/\./g) ?? []).length;
    const alternativeDecimals = (range.match(/\./g) ?? []).length;
    if (original.referenceLow !== null && alternativeDecimals <= originalDecimals) continue;
    source[sourceIndex] = `${source[sourceIndex].slice(0, endOfUnit)} ${range}`;
  }
  return source.join('\n');
}

export interface RecognizedDocument {
  text: string;
  enhancedText: string;
}

export async function recognizeDocument(file: File, progress: (value: number) => void, signal?: AbortSignal): Promise<RecognizedDocument> {
  validateDocument(file);
  signal?.throwIfAborted();
  const ocr: { worker: Worker | null } = { worker: null };
  const getWorker = async () => {
    if (!ocr.worker) {
      ocr.worker = await createWorker('eng');
      await ocr.worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' });
    }
    signal?.throwIfAborted();
    return ocr.worker;
  };
  const recognize = async (canvas: HTMLCanvasElement): Promise<RecognizedDocument> => {
    const currentWorker = await getWorker();
    let rejectAbort: ((reason: Error) => void) | undefined;
    const abort = () => rejectAbort?.(new DOMException('Reading cancelled.', 'AbortError'));
    try {
      signal?.throwIfAborted();
      const cancelled = new Promise<never>((_resolve, reject) => { rejectAbort = reject; });
      signal?.addEventListener('abort', abort, { once: true });
      const result = await Promise.race([currentWorker.recognize(canvas, {}, { blocks: true }), cancelled]);
      const lines = result.data.blocks?.flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines)) ?? [];
      const column = referenceColumn(lines);
      if (!column || column.x >= canvas.width || column.top >= canvas.height) return { text: result.data.text, enhancedText: result.data.text };
      const height = Math.min(canvas.height, column.bottom) - column.top;
      const width = canvas.width - column.x;
      const stretch = Math.min(2, maxPixels / (width * height));
      if (height <= 0 || stretch < 1.4) return { text: result.data.text, enhancedText: result.data.text };
      const cropped = document.createElement('canvas');
      cropped.width = Math.floor(width * stretch);
      cropped.height = height;
      const context = cropped.getContext('2d');
      if (!context) throw new Error('Your browser cannot prepare the reference-range reader.');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, cropped.width, cropped.height);
      context.drawImage(canvas, column.x, column.top, width, height, 0, 0, cropped.width, height);
      try {
        const second = await Promise.race([currentWorker.recognize(cropped, {}, { blocks: true }), cancelled]);
        const reread = second.data.blocks?.flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines)) ?? [];
        return { text: result.data.text, enhancedText: improveReferenceRanges(result.data.text, lines, reread, column.top) };
      } finally {
        cropped.width = 0; cropped.height = 0;
      }
    } finally {
      signal?.removeEventListener('abort', abort);
    }
  };
  try {
    if (file.type !== 'application/pdf') {
      const bitmap = await createImageBitmap(file);
      try {
        signal?.throwIfAborted();
        if (bitmap.width * bitmap.height > maxPixels) throw new Error('This image is too large to read safely. Use an image under 25 megapixels.');
        const scale = Math.min(3, Math.max(1, 2000 / bitmap.width), Math.sqrt(maxPixels / (bitmap.width * bitmap.height)));
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(bitmap.width * scale); canvas.height = Math.floor(bitmap.height * scale);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Your browser cannot prepare this image.');
        context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const result = await recognize(canvas);
        progress(100);
        return result;
      } finally {
        bitmap.close();
      }
    }
    const pdfjs = await import('pdfjs-dist');
    const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const data = await file.arrayBuffer();
    signal?.throwIfAborted();
    const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true });
    const cancelLoading = () => { void loadingTask.destroy(); };
    signal?.addEventListener('abort', cancelLoading, { once: true });
    try {
      const pdf = await loadingTask.promise;
      if (pdf.numPages > maxPages) throw new Error(`PDFs may contain at most ${maxPages} pages.`);
      const pages: string[] = [];
      const enhancedPages: string[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        signal?.throwIfAborted();
        const page = await pdf.getPage(pageNumber);
        try {
          const content = await page.getTextContent();
          const text = pdfTextLines(content.items.filter((item): item is typeof item & PdfTextItem => 'str' in item && 'transform' in item && 'width' in item && 'height' in item));
          if (extractObservations(text).length) {
            pages.push(text);
            enhancedPages.push(text);
          } else {
            const viewport = page.getViewport({ scale: 1 });
            const scale = Math.min(3, Math.max(1, 2000 / viewport.width), Math.sqrt(maxPixels / (viewport.width * viewport.height)));
            const scaled = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.floor(scaled.width); canvas.height = Math.floor(scaled.height);
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Your browser cannot render this PDF.');
            const renderTask = page.render({ canvas, canvasContext: context, viewport: scaled });
            const cancelRender = () => renderTask.cancel();
            signal?.addEventListener('abort', cancelRender, { once: true });
            try { await renderTask.promise; }
            finally { signal?.removeEventListener('abort', cancelRender); }
            const result = await recognize(canvas);
            pages.push([text, result.text].filter(Boolean).join('\n'));
            enhancedPages.push([text, result.enhancedText].filter(Boolean).join('\n'));
            canvas.width = 0; canvas.height = 0;
          }
          progress(Math.round(pageNumber / pdf.numPages * 100));
        } finally {
          page.cleanup();
        }
      }
      return { text: pages.join('\n\n'), enhancedText: enhancedPages.join('\n\n') };
    } finally {
      signal?.removeEventListener('abort', cancelLoading);
      await loadingTask.destroy();
    }
  } finally {
    if (ocr.worker) await ocr.worker.terminate();
  }
}
