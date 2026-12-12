/**
 * Scanned statements: pages that are pictures, with no text in the PDF.
 *
 * Reading the picture is done by an OCR engine you pass in, so the library stays small and never
 * downloads anything itself. `tesseractOcr` adapts Tesseract.js. What comes out is a list of words
 * with positions, which we turn into the same lines a normal PDF gives.
 */
import { isAmount, isDate } from './tokens.js';
import type { TextCell, TextLine } from './types.js';

/** A word found on the picture. Positions are in pixels from the top left. */
export interface OcrWord {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** 0–100 */
  confidence: number;
}

export interface OcrPage {
  words: OcrWord[];
  /** Pixels per PDF point in the picture that was read. */
  scale: number;
}

/** The parts of a pdf.js page an OCR engine needs. */
export interface OcrSource {
  rotate?: number;
  getViewport(o: { scale: number; rotation?: number }): { width: number; height: number };
  render(o: Record<string, unknown>): { promise: Promise<unknown> };
}

/** Reads one page. Only called for pages without text. */
export type OcrEngine = (page: OcrSource, at: { page: number; pages: number }) => Promise<OcrPage>;

// ---------------------------------------------------------------------------
// Tesseract.js adapter
// ---------------------------------------------------------------------------

interface TesseractResult {
  data: {
    blocks: { paragraphs: { lines: { words: { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }[] }[] }[] }[] | null;
  };
}

/** The small part of a Tesseract.js worker that openstatement uses. */
export interface TesseractLike {
  setParameters(params: Record<string, unknown>): Promise<unknown>;
  recognize(image: never, options?: Record<string, unknown>, output?: Record<string, unknown>): Promise<unknown>;
}

export interface TesseractOcrOptions<Canvas> {
  worker: TesseractLike;
  createCanvas(width: number, height: number): Canvas;
  /** Turn the canvas into something Tesseract.js accepts. Browsers can pass the canvas itself. */
  toImage?(canvas: Canvas): unknown;
}

const DPI = 300;
/** Longest side of the picture. Keeps huge pages within what phones can draw. */
const MAX_SIDE = 4000;

/** Use a Tesseract.js worker to read scanned pages. */
export function tesseractOcr<Canvas>({ worker, createCanvas, toImage }: TesseractOcrOptions<Canvas>): OcrEngine {
  return async (page) => {
    const size = page.getViewport({ scale: 1 });
    const scale = Math.min(DPI / 72, MAX_SIDE / Math.max(size.width, size.height));
    // 11 = sparse text: statements are tables, and we work out the rows ourselves.
    await worker.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: String(Math.round(scale * 72)) });
    const read = async (turn: number): Promise<OcrWord[]> => {
      const viewport = page.getViewport({ scale, rotation: ((page.rotate ?? 0) + turn) % 360 });
      const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
      await page.render({ canvas, viewport }).promise;
      // rotateAuto straightens paper that went through the scanner slightly crooked.
      const { data } = (await worker.recognize((toImage ? toImage(canvas) : canvas) as never, { rotateAuto: true }, { blocks: true, text: false })) as TesseractResult;
      return (data.blocks ?? []).flatMap((b) =>
        b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((w) => ({ text: w.text, confidence: w.confidence, ...w.bbox })))),
      );
    };

    let words = await read(0);
    if (looksSideways(words)) {
      for (const turn of [90, 270, 180]) {
        const turned = await read(turn);
        if (sureWords(turned) > sureWords(words)) words = turned;
        if (!looksSideways(words)) break;
      }
    }
    return { words, scale };
  };
}

const sureWords = (words: OcrWord[]) => words.filter((w) => w.confidence >= 70 && /[\p{L}\d]{3}|\d[.,]\d\d/u.test(w.text)).length;

/** Text on its side comes out as a few scraps, and upside down as many unsure words. A page that is read well has plenty of sure ones. */
function looksSideways(words: OcrWord[]): boolean {
  return sureWords(words) < Math.max(8, words.length * 0.4);
}

// ---------------------------------------------------------------------------
// Words → lines
// ---------------------------------------------------------------------------

/** Letters that OCR confuses with digits. */
const LOOKALIKE: Record<string, string> = { O: '0', o: '0', Q: '0', D: '0', l: '1', I: '1', i: '1', '|': '1', Z: '2', S: '5', s: '5', B: '8' };

/** Fix a number or date with a letter in it, like "1,O24.5O" or "S45.00". Anything else is left alone. */
export function fixOcrWord(text: string): string {
  // Table borders stuck to the word, and the different dashes used as a minus.
  const t = text.replace(/^[|[\]_{}]+|[|[\]_{}]+$/g, '').replace(/^[—–−~](?=\s?[$€£]?\d)/, '-');
  if (isAmount(t) || isDate(t)) return t;
  const digits = t.replace(/\D/g, '').length;
  if (digits < 2 || digits < t.replace(/[^\p{L}\d|]/gu, '').length / 2) return t;
  const swap = (s: string) => s.replace(/[OoQDlIi|ZSsB]/g, (c) => LOOKALIKE[c]!);
  const dollar = t.replace(/^(-?)[Ss](?=\d)/, '$1$$');
  for (const guess of [dollar, swap(dollar), swap(t)]) if (isAmount(guess) || isDate(guess)) return guess;
  return t;
}

/** Turn the words of a scanned page into positioned lines, in PDF points. */
export function ocrLines({ words, scale }: OcrPage, page: number): TextLine[] {
  // Grain can add a ghost digit: "11.756" on a page where amounts have two decimals.
  const count = (re: RegExp) => words.filter((w) => re.test(w.text)).length;
  const [dots, commas] = [count(/\d\.\d{2}$/), count(/\d,\d{2}$/)];
  const ghost = dots > commas ? /^(\D{0,2}\d{1,3}(?:,\d{3})*\.\d{2})\d$/ : commas > dots ? /^(\D{0,2}\d{1,3}(?:\.\d{3})*,\d{2})\d$/ : undefined;

  const clean = words
    .map((w) => ({ ...w, text: fixOcrWord(w.text.trim()) }))
    .map((w) => (ghost ? { ...w, text: w.text.replace(ghost, '$1') } : w))
    // Specks and border lines are read as odd marks. Unsure digits are kept: the balances will tell.
    .filter((w) => /[\p{L}\d]/u.test(w.text) ? w.confidence >= 25 || /\d/.test(w.text) : /^[-+$€£()]$/.test(w.text));
  if (clean.length === 0) return [];

  const heights = clean.map((w) => w.y1 - w.y0).sort((a, b) => a - b);
  const typical = heights[Math.floor(heights.length * 0.6)]!;
  const middle = (w: OcrWord) => (w.y0 + w.y1) / 2;

  const rows: { y: number; words: OcrWord[] }[] = [];
  for (const w of [...clean].sort((a, b) => middle(a) - middle(b))) {
    const row = rows[rows.length - 1];
    if (row && middle(w) - row.y <= typical * 0.55) {
      row.words.push(w);
      row.y += (middle(w) - row.y) / row.words.length;
    } else rows.push({ y: middle(w), words: [w] });
  }

  return rows.map((row) => {
    row.words.sort((a, b) => a.x0 - b.x0);
    const height = Math.max(typical, ...row.words.filter((w) => /^[\p{Lu}\d]/u.test(w.text)).map((w) => Math.min(w.y1 - w.y0, typical * 2)));
    const cells: TextCell[] = [];
    let end = -Infinity;
    for (const w of row.words) {
      const cell = cells[cells.length - 1];
      const gap = w.x0 - end;
      if (cell && gap < height * 1.1) {
        // "1,234 .56" is one number that was read in two pieces.
        const split = gap < height * 0.5 && /\d[.,]?$/.test(cell.text) && /^[.,]?\d/.test(w.text) && (/[.,]$/.test(cell.text) || /^[.,]/.test(w.text));
        cell.text += (split ? '' : ' ') + w.text;
        cell.width = w.x1 / scale - cell.x;
      } else cells.push({ text: w.text, x: w.x0 / scale, width: (w.x1 - w.x0) / scale });
      end = Math.max(end, w.x1);
    }
    return { page, y: Math.round((row.y / scale) * 100) / 100, cells, scanned: true };
  });
}
