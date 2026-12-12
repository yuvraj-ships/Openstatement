/**
 * Credit card statements.
 *
 * A card is the mirror image of a bank account: a plain "45.00" is a purchase, and a positive balance
 * is money you owe. How payments are marked differs per bank: "-45.00", "45.00 CR", "+45.00", a
 * separate column, a "Payments" section, or nothing at all. Some print purchases as "45.00-" instead.
 *
 * So we try the possible readings and keep the one where previous balance, payments and purchases
 * add up to the new balance. Results use the same convention as bank accounts: spending is negative,
 * payments and refunds are positive, and a balance you owe is negative.
 */
import { parseAmount, readDate, resolveDate, toIso } from './tokens.js';
import type { DateOrder } from './types.js';

/** What is printed next to an amount. "minus" can mean either direction on a card. */
export type Mark = 'in' | 'out' | 'minus' | undefined;

export interface Money {
  value: number;
  mark: Mark;
}

interface CellLike {
  text: string;
  x0: number;
  x1: number;
  kind: 'date' | 'amount' | 'text';
}

export interface LineLike {
  page: number;
  y: number;
  cells: CellLike[];
  text: string;
}

export interface CardRow {
  description: string[];
  debit?: number;
  credit?: number;
  amount?: number;
  mark?: Mark;
  sectionSign: -1 | 0 | 1;
}

export function readMoney(text: string): Money | undefined {
  const p = parseAmount(text);
  if (!p) return undefined;
  if (p.sign === 0) return { value: p.value, mark: undefined };
  if (p.sign === 1) return { value: p.value, mark: 'in' };
  return { value: p.value, mark: /\d\s?(DR|D|S)\b/i.test(text) ? 'out' : 'minus' };
}

// ---------------------------------------------------------------------------
// Is this a card statement?
// ---------------------------------------------------------------------------

const CARD_TITLE =
  /\b(credit\s+card|card)\s+(account\s+)?(statement|bill|summary)\b|\bstatement\s+of\s+(your\s+)?(credit\s+)?card\b|kreditkarten?-?\s*(abrechnung|umsatz|konto)|relev[eé]\s+de\s+(votre\s+)?carte|(extracto|estado\s+de\s+cuenta|resumen)\s+(de\s+)?(la\s+|su\s+)?tarjeta|estratto\s+conto\s+carta|fatura\s+(do\s+|de\s+)?(seu\s+)?cart[aã]o|creditcard\s*(overzicht|afschrift)/i;

/** Things only a card statement prints. Two different ones are enough. */
const CARD_SIGNS = [
  /\bminimum\s+(payment|amount|due)\b|\bmin\.?\s+(payment|amount)\s+due\b|mindest(betrag|zahlung)|(paiement|montant)\s+minimum|pago\s+m[ií]nimo|pagamento\s+m[ií]nimo|rata\s+minima|minimale?\s+(betaling|aflossing)/i,
  /\b(credit|card|spending)\s+(limit|line)\b|\bavailable\s+credit\b|verf[uü]gungsrahmen|kreditlimit|kartenlimit|plafond|l[ií]mite\s+de\s+cr[eé]dito|limite\s+(della\s+)?carta|fido\s+(della\s+)?carta|kredietlimiet|bestedingslimiet/i,
  /\bpayment\s+due\s+date\b|\btotal\s+(amount|payment)?\s*dues?\b|\bpayment\s+due\b|rechnungsbetrag|montant\s+[aà]\s+payer|total\s+(a|da)\s+pa?gar|total\s+(desta\s+|da\s+)?fatura|totale\s+da\s+pagare/i,
  /\bcash\s+(advances?|access\s+line|withdrawal\s+limit)\b|\b(purchase|annual\s+percentage)\s+(rate|apr)\b|\binterest\s+charged?\s+on\s+purchases\b/i,
  CARD_TITLE,
];

/** `lines` must not include transactions: "CREDIT CARD PAYMENT" is a normal row on a bank statement. */
export function looksLikeCard(lines: LineLike[]): boolean {
  if (lines.slice(0, 15).some((l) => CARD_TITLE.test(l.text) && l.text.length < 90)) return true;
  const found = new Set<RegExp>();
  // Labels are short. Sentences can be adverts: "Apply for a card with a higher credit limit".
  for (const l of lines) {
    for (const c of l.cells) {
      if (c.kind !== 'text' || c.text.length > 60) continue;
      for (const sign of CARD_SIGNS) if (sign.test(c.text)) found.add(sign);
    }
  }
  return found.size >= 2;
}

// ---------------------------------------------------------------------------
// Lines that are not transactions
// ---------------------------------------------------------------------------

/** Dates and amounts from the summary box, e.g. "Payment due date 02/25/26 Minimum payment $25.00". */
export const CARD_SUMMARY =
  /\b(payment\s+due|due\s+date|minimum\s+(payment|amount)|(credit|cash)\s+(limit|line)|available\s+(credit|cash)|statement\s+(date|period|closing)|(opening\/)?closing\s+date|billing\s+(cycle|period|date)|days\s+in)\b|abrechnungsdatum|verf[uü]gungsrahmen|vencimento|vencimiento|fechamento/i;

/** An exchange note under a purchase: "EUR 20.60 at exchange rate 1.1483". */
export const EXCHANGE_NOTE =
  /\b(exchange|exchg|conversion|foreign|currency|wechselkurs|kurs|taux|tipo\s+de\s+cambio|cambio|cota[cç][aã]o|koers)\b|^\s*[A-Z]{3}\s+[\d.,]+\s*$|^\s*[\d.,]+\s+[A-Z]{3}\s*$/i;

/** Interest and fees that some banks print without a date. */
const UNDATED_CHARGE =
  /^\W*(interest|finance)\s+charged?\b|^\W*(late|annual|membership|over\s*limit|foreign\s+transaction|cash\s+advance|service)\b.*\b(fee|charge)\b|^\W*(sollzinsen|zinsen|jahresgeb[uü]hr|int[eé]r[eê]ts|intereses|interessi|juros|encargos|anuidade)\b/i;

const IN_WORDS =
  'payments?|credits?|refunds?|returns?|adjustments?|received|zahlung(?:en|seing[aä]nge)?|gutschriften|paiements?|remboursements?|pagos|abonos|devoluciones|pagamenti|accrediti|pagamentos|cr[eé]ditos|betalingen';
const OUT_WORDS =
  'purchases?|transactions?|charges?|charged|debits?|fees?|interest|cash\\s+advances?|balance\\s+transfers?|spending|ums[aä]tze|k[aä]ufe|eink[aä]ufe|achats|op[eé]rations|compras|consumos|cargos|acquisti|spese|operazioni|lan[cç]amentos|despesas|aankopen';
const FILLER = 'and|other|new|your|total|domestic|international|standard|und|et|y|e|en|de|do|per[ií]odo|details?|summary|thank|you|to|account|this|period';
const title = (words: string) => new RegExp(`^\\W*(?:(?:${words}|${FILLER})(?:[\\s,&/:-]+|$))+$`, 'i');
const TITLE_IN = title(IN_WORDS);
const TITLE_OUT = title(`${OUT_WORDS}|${IN_WORDS}`);
const HAS_OUT = new RegExp(`(?:^|\\W)(?:${OUT_WORDS})(?:\\W|$)`, 'i');

/** "Payments and other credits" = 1, "Purchases" = -1. Only when the whole line is a title. */
export function cardSection(text: string): -1 | 0 | 1 {
  if (TITLE_IN.test(text) && new RegExp(`(?:^|\\W)(?:${IN_WORDS})(?:\\W|$)`, 'i').test(text)) return 1;
  return TITLE_OUT.test(text) && HAS_OUT.test(text) ? -1 : 0;
}

/** A payment to the card, as described on the card's own statement. */
export const CARD_PAYMENT =
  /\b(pa?ymt|pmt|autopay|auto\s*pay|direct\s+debit|thank\s*you|bpay|einzug|lastschrift|zahlung(seingang)?|[uü]berweisung|paiement|pr[eé]l[eè]vement|su\s+pago|pago\s+(recibido|de\s+tarjeta)|pagamento|addebito\s+(diretto|in\s+conto)|betaling|incasso)\b|\bpayments?\b(?!\s+(solutions?|services?|systems?|fee))/i;

// ---------------------------------------------------------------------------
// Balances from the summary box
// ---------------------------------------------------------------------------

const PREVIOUS =
  /^\W*((your\s+)?(previous|opening|last|prior|beginning)\s+(statement\s+)?balance|balance\s+(from|on)\s+(your\s+)?(last|previous)\s+(statement|bill)|previous\s+(amount\s+)?dues?|alter\s+(saldo|kontostand)|vorheriger\s+saldo|saldo\s+(der\s+)?(letzten?|vorigen?)\s+abrechnung|ancien\s+solde|solde\s+pr[eé]c[eé]dent|saldo\s+(anterior|precedente)|(total\s+da\s+)?fatura\s+anterior|vorig\s+saldo)/i;
const NEW =
  /^\W*((your\s+)?(new|closing|current|ending)\s+(statement\s+)?balance|(your\s+)?statement\s+balance|total\s+(payment\s+|amount\s+)?dues?|(total\s+)?(amount|balance)\s+(due|owed|owing)|outstanding\s+balance|neuer\s+(saldo|kontostand)|rechnungsbetrag|nouveau\s+solde|montant\s+(total\s+)?(d[uû]|[aà]\s+payer)|(nuevo|novo|nuovo)\s+saldo|saldo\s+(actual|atual|attuale|final)|total\s+(a|da)\s+pa?gar|total\s+(desta\s+|da\s+)?fatura|totale\s+da\s+pagare|nieuw\s+saldo)(?!.*\b(minimum|points?|rewards?)\b)/i;

/** Is this whole cell a "Previous balance" or "New balance" label? */
export function isBalanceLabel(text: string): boolean {
  return PREVIOUS.test(text) || NEW.test(text);
}

/** Every amount printed beside or below a "previous balance" or "new balance" label. */
export function cardBalances(lines: LineLike[]): { opening: Money[]; closing: Money[] } {
  const opening: Money[] = [];
  const closing: Money[] = [];
  lines.forEach((line, n) => {
    line.cells.forEach((cell, i) => {
      if (cell.kind !== 'text' || cell.text.length > 60) return;
      const into = NEW.test(cell.text) ? closing : PREVIOUS.test(cell.text) ? opening : undefined;
      if (!into) return;
      const money = beside(line, i) ?? below(lines, n, cell);
      if (money && !into.some((m) => m.value === money.value && m.mark === money.mark)) into.push(money);
    });
  });
  return { opening, closing };
}

function beside(line: LineLike, i: number): Money | undefined {
  for (const c of line.cells.slice(i + 1)) {
    if (c.kind === 'amount') return readMoney(c.text);
    if (c.kind === 'text' && !/^[=+\-–−$€£:]$/.test(c.text.trim())) return undefined;
  }
  return undefined;
}

function below(lines: LineLike[], n: number, label: CellLike): Money | undefined {
  for (const next of lines.slice(n + 1, n + 3)) {
    if (next.page !== lines[n]!.page || next.y - lines[n]!.y > 45) return undefined;
    const under = next.cells
      .filter((c) => c.kind === 'amount')
      .map((c) => ({ c, d: Math.min(Math.abs(c.x0 - label.x0), Math.abs(c.x1 - label.x1), Math.abs(c.x0 + c.x1 - label.x0 - label.x1) / 2) }))
      .sort((a, b) => a.d - b.d)[0];
    if (under && under.d <= 20) return readMoney(under.c.text);
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Statement date
// ---------------------------------------------------------------------------

const STATEMENT_DATE =
  /\b(statement\s+(date|period|closing)|closing\s+date|billing\s+(cycle|period|date)|days\s+in)\b|abrechnungsdatum|rechnungsdatum|date\s+d['’]arr[eê]t[eé]|fecha\s+de\s+corte|fechamento|data\s+(di\s+)?chiusura/i;
const DUE_DATE = /\bdue\b|f[aä]llig|[eé]ch[eé]ance|vencim(i)?ento|scadenza|vervaldatum/i;

/**
 * The day the statement closed, so "12/30" on a January statement is last year. Falls back to the
 * payment due date, which every purchase is also before.
 */
export function cardClosingDate(lines: LineLike[], order: DateOrder): string | undefined {
  const datesIn = (text: string): string[] => {
    const words = text.replace(/[|()]/g, ' ').split(/\s+/);
    const found: string[] = [];
    for (let i = 0; i < words.length; i++) {
      for (let len = 3; len >= 1; len--) {
        const raw = readDate(words.slice(i, i + len).join(' ').replace(/[,:]$/, ''));
        const d = raw && resolveDate(raw, order);
        if (!d?.year) continue;
        found.push(toIso({ year: d.year, month: d.month, day: d.day }));
        i += len - 1;
        break;
      }
    }
    return found;
  };
  const near = (label: RegExp, not?: RegExp): string[] =>
    lines.flatMap((l, n) =>
      l.cells.flatMap((c, i) => {
        if (c.kind !== 'text' || !label.test(c.text)) return [];
        const own = datesIn([c.text, ...untilNextLabel(l, i)].join(' '));
        if (own.length || not?.test(c.text)) return own;
        const under = lines[n + 1]?.cells.filter((u) => u.kind !== 'amount' && Math.abs(u.x0 - c.x0) <= 20) ?? [];
        return under.flatMap((u) => datesIn(u.text));
      }),
    );
  return near(STATEMENT_DATE).sort().pop() ?? near(DUE_DATE).sort()[0];
}

function untilNextLabel(line: LineLike, i: number): string[] {
  const out: string[] = [];
  for (const c of line.cells.slice(i + 1)) {
    if (c.kind === 'text' && !/\d/.test(c.text) && c.text.trim().length > 2) break;
    out.push(c.text);
  }
  return out;
}

/** The latest year that doesn't put the purchase after the statement closed. */
export function yearBefore(month: number, day: number, closing: string): number {
  const year = Number(closing.slice(0, 4));
  // A few days of slack: some banks post purchases just after the closing date.
  const days = (Date.parse(`${toIso({ year, month, day })}T00:00:00Z`) - Date.parse(`${closing}T00:00:00Z`)) / 86_400_000;
  return days > 5 ? year - 1 : year;
}

// ---------------------------------------------------------------------------
// Which way does the money go?
// ---------------------------------------------------------------------------

interface Reading {
  /** What "-" means: money in (most card statements), or money out (like a bank statement). */
  minus: 'in' | 'out';
  /** Unmarked amounts follow the section title they are under. */
  sections: boolean;
  /** Unmarked amounts described as a payment are money in. */
  words: boolean;
}

export interface CardResult {
  /** Signed amount per row: spending negative, payments and refunds positive. */
  amounts: number[];
  /** Interest and fees printed without a date that are needed to reach the new balance. */
  charges: { description: string; amount: number }[];
  opening?: number;
  closing?: number;
  /** How to read a balance printed next to a row. Owed is negative. */
  balance(m: Money): number;
}

const cents = (n: number) => Math.round(n * 100);

export function settleCard(rows: CardRow[], lines: LineLike[]): CardResult {
  const { opening, closing } = cardBalances(lines);
  const charges = lines.flatMap((l) => {
    const amounts = l.cells.filter((c) => c.kind === 'amount');
    const text = l.cells.filter((c) => c.kind === 'text').map((c) => c.text).join(' ');
    if (amounts.length !== 1 || l.cells.some((c) => c.kind === 'date') || !UNDATED_CHARGE.test(text)) return [];
    const value = readMoney(amounts[0]!.text)?.value ?? 0;
    return value > 0 ? [{ description: text, amount: -value }] : [];
  });

  const readings = possibleReadings(rows);
  for (const extra of charges.length ? [[], charges] : [[]]) {
    for (const reading of readings) {
      const amounts = rows.map((r) => amountOf(r, reading));
      const net = [...amounts, ...extra.map((e) => e.amount)].reduce((s, a) => s + cents(a), 0);
      for (const o of opening) {
        for (const c of closing) {
          const from = balanceOf(o, reading);
          const to = balanceOf(c, reading);
          if (cents(from) + net === cents(to)) {
            return { amounts, charges: extra, opening: from, closing: to, balance: (m) => balanceOf(m, reading) };
          }
        }
      }
    }
  }

  // Nothing adds up, or the balances aren't printed: the most likely reading.
  const reading = readings[0]!;
  return {
    amounts: rows.map((r) => amountOf(r, reading)),
    charges: [],
    ...(opening[0] ? { opening: balanceOf(opening[0], reading) } : {}),
    ...(closing[0] ? { closing: balanceOf(closing[0], reading) } : {}),
    balance: (m) => balanceOf(m, reading),
  };
}

function possibleReadings(rows: CardRow[]): Reading[] {
  const isPayment = (r: CardRow) => CARD_PAYMENT.test(r.description.join(' '));
  const minus = rows.filter((r) => r.mark === 'minus');
  const plain = rows.filter((r) => r.amount !== undefined && !r.mark);
  let likely: Reading['minus'] = 'in';
  if (minus.some(isPayment)) likely = 'in';
  else if (minus.length > 0 && (plain.some(isPayment) || minus.length > rows.length / 2)) likely = 'out';
  const marked = rows.some((r) => r.mark);
  const sectioned = rows.some((r) => r.sectionSign === 1);

  const all: Reading[] = [];
  for (const m of likely === 'in' ? (['in', 'out'] as const) : (['out', 'in'] as const)) {
    // With marks on the page, an unmarked amount means something by itself. Without any, look for hints.
    const hints = [
      { sections: false, words: false },
      { sections: true, words: false },
      { sections: false, words: true },
    ];
    if (!marked) hints.sort((a, b) => Number(sectioned ? b.sections : b.words) - Number(sectioned ? a.sections : a.words));
    for (const h of hints) all.push({ minus: m, ...h });
  }
  return all;
}

function amountOf(r: CardRow, reading: Reading): number {
  if (r.debit !== undefined || r.credit !== undefined) return (r.credit ?? 0) - (r.debit ?? 0);
  const v = r.amount ?? 0;
  if (v === 0) return 0; // never -0
  if (r.mark === 'in') return v;
  if (r.mark === 'out') return -v;
  if (r.mark === 'minus') return reading.minus === 'in' ? v : -v;
  if (reading.sections && r.sectionSign !== 0) return v * r.sectionSign;
  if (reading.words && CARD_PAYMENT.test(r.description.join(' '))) return v;
  return reading.minus === 'in' ? -v : v;
}

function balanceOf(m: Money, reading: Reading): number {
  const inFavour = m.mark === 'in' || (m.mark === 'minus' && reading.minus === 'in');
  return inFavour || m.value === 0 ? m.value : -m.value;
}
