import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { parsePdf, type PdfJsLike } from '../src/index.js';
import { renderWorldPdf, world } from './fixtures/world.js';

describe('statements from Nigeria and Europe', () => {
  for (const c of world) {
    it(c.title, async () => {
      const r = await parsePdf(await renderWorldPdf(c), { pdfjs: pdfjs as unknown as PdfJsLike });
      expect(r.transactions.map((t) => [t.date, t.amount])).toEqual(c.want.map(([date, amount]) => [date, amount]));
      r.transactions.forEach((t, i) => expect(t.description).toContain(c.want[i]![2]));
      for (const t of r.transactions) expect(t.description).not.toMatch(/^-|-$/);
      expect(r.meta.openingBalance).toBe(c.opening);
      expect(r.meta.closingBalance).toBe(c.closing);
      expect(r.meta.currency).toBe(c.currency);
      expect(r.meta.warnings).toEqual([]);
      expect(r.meta.confidence).toBe(1);
    });
  }
});
