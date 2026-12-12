import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { type Canvas, createCanvas } from '@napi-rs/canvas';
import { degrees, PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type OcrEngine, type OcrWord, parseLines, type PdfJsLike, parsePdf, readPdf, type TextLine, tesseractOcr } from '../src/index.js';
import { fixOcrWord, ocrLines } from '../src/ocr.js';
import { creditCard, expected, renderSamplePdf, samples } from './fixtures/samples.js';
import { scanPdf } from './fixtures/scan.js';

const lib = pdfjs as unknown as PdfJsLike;
const sample = (id: string) => [creditCard, ...samples].find((s) => s.id === id)!;

describe('words from a picture', () => {
  it.each([
    ['1,O24.5O', '1,024.50'],
    ['S45.00', '$45.00'],
    ['|2,500.00|', '2,500.00'],
    ['—45.00', '-45.00'],
    ['O1/02/2026', '01/02/2026'],
  ])('reads %s as %s', (from, to) => expect(fixOcrWord(from)).toBe(to));

  it.each(['TESCO', 'SO2', 'B8', '#1184', 'Oslo', '12,50', 'I0S'])('leaves %s alone', (word) => expect(fixOcrWord(word)).toBe(word));

  const word = (text: string, x0: number, y0: number, confidence = 90): OcrWord => ({ text, x0, y0, x1: x0 + text.length * 18, y1: y0 + 30, confidence });

  it('puts words of one row together and keeps columns apart', () => {
    const lines = ocrLines({ scale: 4, words: [word('45.00', 1400, 204), word('01/02/2026', 100, 200), word('COFFEE', 400, 198), word('SHOP', 520, 202), word('NEXT', 100, 260)] }, 3);
    expect(lines.map((l) => l.cells.map((c) => c.text))).toEqual([['01/02/2026', 'COFFEE SHOP', '45.00'], ['NEXT']]);
    expect(lines[0]).toMatchObject({ page: 3, scanned: true });
    expect(lines[0]!.cells[2]!.x).toBe(350); // PDF points
  });

  it('drops specks and a ghost digit made by grain', () => {
    const lines = ocrLines({ scale: 4, words: [word('500.00', 1400, 100), word('60.00', 1400, 200), word('11.756', 1400, 300), word('~', 900, 300, 20)] }, 1);
    expect(lines.flatMap((l) => l.cells.map((c) => c.text))).toEqual(['500.00', '60.00', '11.75']);
  });
});

describe('checking a scan against its balances', () => {
  const rows = (cells: string[][], scanned = true): TextLine[] =>
    cells.map((c, i) => ({ page: 1, y: 100 + i * 20, cells: c.map((text, j) => ({ text, x: [40, 120, 400, 500][j]!, width: text.length * 5 })), ...(scanned ? { scanned } : {}) }));
  const header = ['Date', 'Description', 'Amount', 'Balance'];
  const good = [header, ['01/13/2026', 'A', '-10.00', '990.00'], ['01/14/2026', 'B', '-15.49', '974.51'], ['01/15/2026', 'C', '-4.51', '970.00'], ['01/16/2026', 'D', '+30.00', '1,000.00'], ['01/17/2026', 'E', '-1.00', '999.00']];
  const misread = (row: number, col: number, text: string) => good.map((r, i) => r.map((c, j) => (i === row && j === col ? text : c)));
  const amounts = (lines: TextLine[]) => parseLines(lines).transactions.map((t) => t.amount);

  it('fixes one wrong digit when the balances on both sides prove it, and says so', () => {
    const r = parseLines(rows(misread(3, 2, '-4.57')));
    expect(r.transactions[2]!.amount).toBe(-4.51);
    expect(r.meta.warnings.join()).toContain('2026-01-15: 4.51 was first read as 4.57');
  });

  it('fixes a wrong digit in a balance', () => {
    const r = parseLines(rows(misread(3, 3, '976.00')));
    expect(r.transactions.map((t) => t.balance)).toEqual([990, 974.51, 970, 1000, 999]);
    expect(r.meta.balanceCheck).toMatchObject({ checked: 4, matched: 4 });
  });

  it('does not guess when more than one digit is off', () => {
    const r = parseLines(rows(misread(3, 2, '-8.77')));
    expect(r.transactions[2]!.amount).toBe(-8.77);
    expect(r.meta.balanceCheck.matched).toBeLessThan(r.meta.balanceCheck.checked);
  });

  it('never changes numbers that came from real text', () => {
    expect(amounts(rows(misread(3, 2, '-4.57'), false))[2]).toBe(-4.57);
  });

  it('says which amounts nothing confirms', () => {
    const r = parseLines(rows(good));
    expect(r.meta.balanceCheck.unconfirmed).toBe(1);
    expect(r.meta.warnings.join()).toContain('no balance confirms the first amount');
    expect(parseLines(rows(good, false)).meta.balanceCheck.unconfirmed).toBeUndefined();
  });

  it('lists a line whose amount could not be read', () => {
    const r = parseLines(rows(misread(5, 2, '1.0%0').map((r, i) => (i === 5 ? r.slice(0, 3) : r))));
    expect(r.meta.warnings.join()).toMatch(/Couldn't read the amount in 1 line: "01\/17\/2026 E/);
  });
});

describe('when OCR is used', () => {
  const never: OcrEngine = () => Promise.reject(new Error('should not be called'));

  it('is never used for pages with text, or blank pages', async () => {
    const doc = await PDFDocument.load(await renderSamplePdf(sample('us-signed-amounts')));
    doc.addPage();
    const r = await parsePdf(await doc.save(), { pdfjs: lib, ocr: never });
    expect(r.transactions).toHaveLength(9);
    expect(r.meta.scannedPages).toBeUndefined();
  });

  it('says a scan is a scan when there is no OCR', async () => {
    const r = await parsePdf(await scanPdf(await renderSamplePdf(sample('uk-paid-in-out')), { dpi: 72 }), { pdfjs: lib });
    expect(r.transactions).toEqual([]);
    expect(r.meta.warnings[0]).toMatch(/looks like a scan/);
  });
});

describe('real scans, read with Tesseract', () => {
  let worker: Awaited<ReturnType<typeof createWorker>>;
  let ocr: OcrEngine;
  beforeAll(async () => {
    const langPath = join(dirname(createRequire(import.meta.url).resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
    worker = await createWorker('eng', 1, { langPath, cacheMethod: 'none' });
    ocr = tesseractOcr<Canvas>({ worker, createCanvas, toImage: (c) => c.toBuffer('image/png') });
  }, 60_000);
  afterAll(() => worker?.terminate());

  it.each(['uk-paid-in-out', 'de-comma-decimal', 'us-credit-card'])('%s', async (id) => {
    const s = sample(id);
    const r = await parsePdf(await scanPdf(await renderSamplePdf(s)), { pdfjs: lib, ocr });
    expect(r.transactions.map((t) => [t.date, t.amount])).toEqual(expected(s).map((e) => [e.date, e.amount]));
    expect(r.meta.scannedPages).toBe(new Set(r.lines.map((l) => l.page)).size);
    expect(r.meta.confidence).toBe(1);
  }, 120_000);

  it.each([90, 180, 270])('turns a page that was scanned at %i degrees', async (angle) => {
    const doc = await PDFDocument.load(await scanPdf(await renderSamplePdf(sample('uk-paid-in-out'))));
    const turned = await PDFDocument.create();
    const page = await turned.embedPage(doc.getPage(0));
    const { width: w, height: h } = page;
    const [size, x, y]: [[number, number], number, number] = angle === 90 ? [[h, w], h, 0] : angle === 180 ? [[w, h], w, h] : [[h, w], 0, w];
    turned.addPage(size).drawPage(page, { x, y, rotate: degrees(angle) });
    const lines = await readPdf(await turned.save(), { pdfjs: lib, ocr });
    expect(parseLines(lines).meta.balanceCheck).toMatchObject({ checked: 7, matched: 7 });
  }, 120_000);
});
