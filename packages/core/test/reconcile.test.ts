import { describe, expect, it } from 'vitest';
import { parseLines, type TextLine } from '../src/index.js';

/** Build text lines from rows of [x, text] pairs, 14pt apart. */
function lines(rows: [number, string][][], page = 1): TextLine[] {
  return rows.map((cells, i) => ({
    page,
    y: 100 + i * 14,
    cells: cells.map(([x, text]) => ({ x, text, width: text.length * 4.5 })),
  }));
}

// A made-up statement with no running-balance column, only opening and closing balances.
const statement = (page = 1) =>
  lines(
    [
      [[40, 'Sample Community Bank · Account statement']],
      [[40, 'Opening balance'], [460, '42,815.50']],
      [[40, 'Date'], [100, 'Description'], [320, 'Debit'], [400, 'Credit']],
      [[40, '03/02/2026'], [100, 'Customer payment'], [400, '18,450.25']],
      [[40, '05/02/2026'], [100, 'Payroll'], [320, '8,200.00']],
      [[40, '09/02/2026'], [100, 'Equipment lease'], [320, '2,970.80']],
      [[40, '14/02/2026'], [100, 'Utilities'], [320, '750.00']],
      [[40, 'Closing balance'], [460, '49,344.95']],
    ],
    page,
  );

describe('opening + transactions = closing', () => {
  it('reconciles a statement without a running-balance column and is fully confident', () => {
    const r = parseLines(statement());
    expect(r.transactions.map((t) => t.amount)).toEqual([18450.25, -8200, -2970.8, -750]);
    expect(r.meta.balanceCheck).toEqual({ checked: 0, matched: 0, total: { expected: 49344.95, found: 49344.95, matched: true } });
    expect(r.meta.confidence).toBe(1);
    expect(r.meta.warnings).toEqual([]);
  });

  it('warns and lowers confidence when the totals do not add up', () => {
    const rows = statement().filter((l) => !l.cells.some((c) => c.text === 'Utilities'));
    const r = parseLines(rows);
    expect(r.meta.balanceCheck.total).toEqual({ expected: 49344.95, found: 50094.95, matched: false });
    expect(r.meta.confidence).toBe(0.5);
    expect(r.meta.warnings.join(' ')).toMatch(/comes to 50094\.95, but the statement's closing balance is 49344\.95/);
  });

  it('adds up in cents, so many small amounts do not drift', () => {
    const rows: [number, string][][] = [[[40, 'Opening balance'], [460, '0.00']], [[40, 'Date'], [100, 'Description'], [320, 'Debit'], [400, 'Credit']]];
    for (let d = 1; d <= 28; d++) rows.push([[40, `${String(d).padStart(2, '0')}/02/2026`], [100, 'Interest'], [400, '0.10']]);
    rows.push([[40, 'Closing balance'], [460, '2.80']]);
    const r = parseLines(lines(rows));
    expect(r.meta.balanceCheck.total?.matched).toBe(true);
  });

  it('leaves the check out when the statement has no opening or closing balance', () => {
    const r = parseLines(statement().filter((l) => !/balance/i.test(l.cells[0]!.text)));
    expect(r.meta.balanceCheck.total).toBeUndefined();
  });
});

describe('PDFs with other documents bundled in', () => {
  const invoice = lines(
    [
      [[40, 'Sample Supply Co. · INVOICE INV-2026-0042']],
      [[40, 'Date'], [100, 'Item'], [300, 'Qty'], [360, 'Unit price'], [460, 'Amount']],
      [[40, '01/02/2026'], [100, 'Anchor bolts (box)'], [300, '7'], [360, '14.25'], [460, '99.75']],
      [[40, '01/02/2026'], [100, 'Structural adhesive tube'], [300, '4'], [360, '18.50'], [460, '74.00']],
      [[40, 'Subtotal'], [460, '173.75']],
    ],
    1,
  );
  const billOfLading = lines(
    [
      [[40, 'BILL OF LADING · BOL-88412']],
      [[40, '20/02/2026'], [100, 'Pallets shipped'], [460, '12.00']],
    ],
    3,
  );

  it('reads only the statement page of a 3-page packet', () => {
    const r = parseLines([...invoice, ...statement(2), ...billOfLading]);
    expect(r.transactions.map((t) => [t.description, t.amount, t.page])).toEqual([
      ['Customer payment', 18450.25, 2],
      ['Payroll', -8200, 2],
      ['Equipment lease', -2970.8, 2],
      ['Utilities', -750, 2],
    ]);
    expect(r.meta.openingBalance).toBe(42815.5);
    expect(r.meta.closingBalance).toBe(49344.95);
    expect(r.meta.balanceCheck.total?.matched).toBe(true);
    expect(r.meta.confidence).toBe(1);
    expect(r.meta.warnings).toEqual([
      'Skipped page 1: it looks like an invoice, not part of the bank statement.',
      'Skipped page 3: it looks like a bill of lading, not part of the bank statement.',
    ]);
  });

  it('keeps statement continuation pages that have no header', () => {
    const cont = lines([[[40, '20/02/2026'], [100, 'Invoice payment to Sample Supply'], [320, '173.75']]], 2);
    const first = statement(1).filter((l) => !/closing/i.test(l.cells[0]!.text));
    const r = parseLines([...first, ...cont, ...lines([[[40, 'Closing balance'], [460, '49,171.20']]], 2).map((l) => ({ ...l, y: 200 }))]);
    expect(r.transactions.map((t) => t.description)).toContain('Invoice payment to Sample Supply');
    expect(r.meta.balanceCheck.total?.matched).toBe(true);
    expect(r.meta.warnings).toEqual([]);
  });

  it('does not drop anything when no page looks like a statement', () => {
    const r = parseLines(invoice);
    expect(r.transactions.length).toBe(2);
  });
});
