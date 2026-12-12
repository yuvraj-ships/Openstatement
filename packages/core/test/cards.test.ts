import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { getInsights, mergeStatements, parsePdf, type PdfJsLike, toJSON, toOFX, toQIF } from '../src/index.js';
import { cards } from './fixtures/cards.js';
import { creditCard, expected, renderSamplePdf, samples } from './fixtures/samples.js';
import { renderWorldPdf, world, type WorldCase } from './fixtures/world.js';

const read = async (c: WorldCase, more = {}) => parsePdf(await renderWorldPdf(c), { pdfjs: pdfjs as unknown as PdfJsLike, ...more });

describe('credit card statements', () => {
  for (const c of cards) {
    it(c.title, async () => {
      const want = [...c.want].sort((a, b) => a[0].localeCompare(b[0]));
      const r = await read(c);
      expect(r.transactions.map((t) => [t.date, t.amount])).toEqual(want.map(([date, amount]) => [date, amount]));
      r.transactions.forEach((t, i) => expect(t.description).toContain(want[i]![2]));
      expect(r.meta.accountType).toBe('card');
      expect(r.meta.openingBalance).toBe(c.opening);
      expect(r.meta.closingBalance).toBe(c.closing);
      expect(r.meta.currency).toBe(c.currency);
      expect(r.meta.warnings).toEqual([]);
      expect(r.meta.confidence).toBe(1);
    });
  }

  it('reads the demo statement on the website', async () => {
    const r = await parsePdf(await renderSamplePdf(creditCard), { pdfjs: pdfjs as unknown as PdfJsLike });
    expect(r.transactions.map((t) => [t.date, t.amount])).toEqual(expected(creditCard).map((t) => [t.date, t.amount]));
    expect(r.meta).toMatchObject({ accountType: 'card', confidence: 1, warnings: [], closingBalance: -596.05 });
  });

  it('says so when a purchase is missing, whatever the marks could mean', async () => {
    for (const c of cards.filter((x) => x.closing !== undefined)) {
      const broken = structuredClone(c);
      const gone = c.want[c.want.length - (c.id === 'card-us-undated-interest' ? 2 : 1)]![2];
      broken.pages = broken.pages.map((rows) => rows.filter((row) => !row.some((cell) => cell.includes(gone))));
      const { meta } = await read(broken);
      expect([c.id, meta.balanceCheck.total?.matched]).toEqual([c.id, false]);
      expect(meta.confidence).toBeLessThanOrEqual(0.5);
      expect(meta.warnings.join()).toContain('Some rows may be missing');
    }
  });

  it('can be told the account type', async () => {
    const uk = cards.find((c) => c.id === 'card-uk-cr')!;
    expect((await read(uk, { accountType: 'bank' })).meta.accountType).toBe('bank');
    const bank = world.find((c) => c.id === 'es-importe-saldo')!;
    expect((await read(bank, { accountType: 'card' })).meta.accountType).toBe('card');
  });

  it('exports as a credit card account', async () => {
    const r = await read(cards.find((c) => c.id === 'card-uk-cr')!);
    const ofx = toOFX(r);
    expect(ofx).toContain('<CREDITCARDMSGSRSV1><CCSTMTTRNRS>');
    expect(ofx).toContain('<CCACCTFROM><ACCTID>openstatement</ACCTID></CCACCTFROM>');
    expect(ofx).toContain('<TRNAMT>-48.15</TRNAMT>');
    expect(ofx).toContain('<BALAMT>-210.89</BALAMT>');
    expect(ofx).not.toContain('BANKACCTFROM');
    expect(toQIF(r.transactions, { accountType: 'card' })).toMatch(/^!Type:CCard\n/);
    expect(JSON.parse(toJSON(r)).accountType).toBe('card');
  });

  it('does not count card payments as income, or twice with the bank statement', async () => {
    const r = await read(cards.find((c) => c.id === 'card-uk-cr')!);
    expect(r.transactions.find((t) => t.amount > 0)!.category).toBe('Card payments');
    expect(getInsights(r.transactions).totals).toEqual({ moneyIn: 0, moneyOut: 210.89, net: -210.89 });

    const row = { description: 'DD THISTLE CARD', category: 'Other', page: 1 };
    const both = mergeStatements([
      { name: 'card', transactions: r.transactions },
      {
        name: 'bank',
        transactions: [
          { ...row, date: '2026-01-08', amount: -212.4 },
          { ...row, date: '2026-01-09', amount: -30, description: 'CASH' },
          // The same amount months later is something else.
          { ...row, date: '2026-04-09', amount: -212.4, description: 'NEW TYRES' },
        ],
      },
    ]).transactions;
    expect(getInsights(both).totals.moneyOut).toBe(453.29); // 210.89 on the card + 30 + 212.40
  });

  it('does not mistake bank accounts for cards', async () => {
    for (const c of world) expect([c.id, (await read(c)).meta.accountType]).toEqual([c.id, 'bank']);
    for (const s of samples) {
      const r = await parsePdf(await renderSamplePdf(s), { pdfjs: pdfjs as unknown as PdfJsLike });
      expect([s.id, r.meta.accountType]).toEqual([s.id, 'bank']);
    }
  });
});
