import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { toCSV, toJSON, toOFX, toQIF } from '../export.js';
import { getInsights } from '../insights.js';
import { mergeStatements } from '../merge.js';
import type { OcrEngine } from '../ocr.js';
import { type PdfJsLike, PdfPasswordError, parsePdf } from '../pdf.js';
import type { AccountType, DateOrder, ParseResult } from '../types.js';
import { SCAN_COMMAND, type ScanReader } from './ocr.js';

export interface Io {
  cwd: string;
  env: Record<string, string | undefined>;
  /** The converted statement, only when the user asked for it with `-o -`. */
  stdout(text: string): void;
  /** Everything meant for a person. */
  stderr(text: string): void;
  color: boolean;
  version: string;
  loadPdfJs(): Promise<PdfJsLike>;
  /** Undefined when the optional OCR packages aren't installed. */
  loadScanReader?(): Promise<ScanReader | undefined>;
  /** Ask for a password without showing it. Undefined when nobody is there to answer. */
  askPassword?(question: string): Promise<string | undefined>;
}

/** Exit codes, so scripts can tell the cases apart. */
export const EXIT = { ok: 0, failed: 1, usage: 2, unverified: 3 } as const;

type Format = 'csv' | 'excel' | 'json' | 'ofx' | 'qif';
const EXTENSION: Record<Format, string> = { csv: '.csv', excel: '.csv', json: '.json', ofx: '.ofx', qif: '.qif' };
const FORMATS = Object.keys(EXTENSION) as Format[];

export const HELP = `
openstatement: turn bank and credit card statement PDFs into CSV, Excel-friendly CSV, JSON, OFX or QIF.
Everything happens on this computer. Nothing is uploaded.

Usage
  npx openstatement statement.pdf              write statement.csv next to the PDF
  npx openstatement jan.pdf feb.pdf mar.pdf    merge several months into statements.csv
  npx openstatement ./statements               merge every PDF in a folder

Format (CSV if you don't pick one)
  --csv           comma-separated values
  --excel         CSV that opens cleanly in Excel, with the statement's decimal style
  --json          transactions, balances and checks, for scripts
  --ofx           for GnuCash, YNAB, Actual Budget, Firefly III, Quicken
  --qif           for older finance apps

Output
  -o, --output <file>     where to save; "-o -" prints to the terminal or a pipe
  --separate              one output file per PDF instead of one merged file
  --force                 replace the output file if it already exists
  --insights              also show months, top category and repeating payments
  -q, --quiet             only show problems

Reading
  --password <password>   for protected PDFs. Leave it out and you'll be asked, or set
                          OPENSTATEMENT_PASSWORD to keep it out of your shell history
  --date-order <order>    DMY, MDY or YMD, if dates come out wrong
  --currency <code>       such as EUR, if it isn't detected
  --account <type>        bank or card, if a credit card isn't recognised
  --strict                exit with code 3 unless the balances confirm every amount

Scans (pages that are pictures)
  Reading these needs three more packages, about 100 MB on disk:
  ${SCAN_COMMAND} scan.pdf

  -h, --help    -v, --version

Exit codes: 0 done, 1 a file could not be read or saved, 2 wrong options, 3 --strict failed
`.trimStart();

class UsageError extends Error {}

interface Statement {
  path: string;
  name: string;
  result: ParseResult;
}

export async function run(argv: string[], io: Io): Promise<number> {
  try {
    return await main(argv, io);
  } catch (err) {
    if (err instanceof UsageError) {
      io.stderr(`${err.message}\nRun "openstatement --help" to see every option.\n`);
      return EXIT.usage;
    }
    io.stderr(`${message(err)}\n`);
    return EXIT.failed;
  }
}

async function main(argv: string[], io: Io): Promise<number> {
  const { values: opts, positionals } = readArgs(argv);
  if (opts.help) {
    io.stdout(HELP);
    return EXIT.ok;
  }
  if (opts.version) {
    io.stdout(`${io.version}\n`);
    return EXIT.ok;
  }
  if (positionals.length === 0) {
    io.stderr(HELP);
    return EXIT.usage;
  }

  const format = pickFormat(opts);
  const toStdout = opts.output === '-';
  const dateOrder = opts['date-order']?.toUpperCase();
  if (dateOrder !== undefined && !['DMY', 'MDY', 'YMD'].includes(dateOrder)) {
    throw new UsageError(`--date-order must be DMY, MDY or YMD, not "${opts['date-order']}".`);
  }
  const account = opts.account?.toLowerCase();
  if (account !== undefined && account !== 'bank' && account !== 'card') {
    throw new UsageError(`--account must be bank or card, not "${opts.account}".`);
  }
  const currency = opts.currency?.toUpperCase();
  if (currency !== undefined && !/^[A-Z]{3}$/.test(currency)) {
    throw new UsageError(`--currency must be a 3-letter code such as EUR, not "${opts.currency}".`);
  }
  if (opts.output && extname(opts.output).toLowerCase() === '.pdf') {
    throw new UsageError('The output file can\'t be a .pdf. Try a name ending in .csv, .json, .ofx or .qif.');
  }

  const files = await findPdfs(positionals, io.cwd);
  if (opts.separate && opts.output && files.length > 1) {
    throw new UsageError('--separate saves each file next to its PDF, so it can\'t be used with --output.');
  }

  const paint = painter(io.color);
  const say = (text: string) => {
    if (!opts.quiet) io.stderr(`${text}\n`);
  };
  const problem = (text: string) => io.stderr(`${text}\n`);

  // 1. Read every PDF. One bad file doesn't stop the others, but it is never left out silently.
  const pdfjs = await io.loadPdfJs();
  const passwords = [opts.password, io.env.OPENSTATEMENT_PASSWORD].filter((p): p is string => !!p);
  const statements: Statement[] = [];
  const failed: string[] = [];
  const scans = scanReading(io, say);
  let unverified = 0;
  for (const path of files) {
    const name = displayName(path, files);
    try {
      const data = await readFile(path);
      if (!data.subarray(0, 1024).includes('%PDF')) throw new Error('This is not a PDF file.');
      const pictures = scans.forFile();
      const result = await open(data, name, pdfjs, passwords, io, pictures.ocr, {
        ...(dateOrder ? { dateOrder: dateOrder as DateOrder } : {}),
        ...(currency ? { currency } : {}),
        ...(account ? { accountType: account as AccountType } : {}),
      });
      const unread = [...pictures.unread].sort((a, b) => a - b);
      if (result.transactions.length === 0 && unread.length > 0) throw new Error(scanHelp(path, io.cwd));
      if (unread.length > 0) {
        result.meta.warnings.push(`Page ${unread.join(', ')} ${unread.length === 1 ? 'is a picture and was' : 'are pictures and were'} not read. To include scans, run: ${SCAN_COMMAND}`);
      }
      if (result.transactions.length === 0) {
        throw new Error(result.meta.warnings[0] ?? 'No transactions found.');
      }
      statements.push({ path, name, result });
      const check = verdict(result.meta);
      if (check.state !== 'ok') unverified++;
      say(`${paint.bold(name)}  ${summary(result)}`);
      const mark = { ok: paint.green('✓'), unknown: paint.yellow('?'), bad: paint.red('!') }[check.state];
      (check.state === 'bad' && opts.quiet ? (t: string) => problem(`${name}: ${t}`) : say)(`  ${mark} ${check.text}`);
      for (const w of result.meta.warnings) say(`  ${paint.yellow('!')} ${w}`);
      if (result.meta.scannedPages) say('  This was read from a scan: balances can\'t check dates and descriptions, so give those a quick look.');
    } catch (err) {
      failed.push(name);
      problem(`${paint.bold(name)}\n  ${paint.red('✗')} ${message(err)}`);
    }
  }
  await scans.close();
  if (statements.length === 0) return EXIT.failed;

  // 2. Save.
  const outputs = opts.separate
    ? statements.map((s) => ({ result: s.result, text: render([s], s.result, format, false), path: nextTo(s.path, format) }))
    : [merge(statements, files.length > 1, format, opts.output, io, say)];
  if (failed.length > 0) {
    problem(`${paint.red('!')} Not included: ${failed.join(', ')}`);
  }

  let saveFailed = false;
  for (const out of outputs) {
    if (toStdout) {
      io.stdout(out.text);
      continue;
    }
    const shown = relative(io.cwd, out.path) || out.path;
    try {
      await writeFile(out.path, out.text, { flag: opts.force ? 'w' : 'wx' });
      say(`${paint.green('Saved')} ${shown}`);
    } catch (err) {
      saveFailed = true;
      const code = (err as { code?: string }).code;
      if (code === 'EEXIST') problem(`${shown} already exists, so it was left alone. Add --force to replace it, or -o to pick another name.`);
      else if (code === 'ENOENT') problem(`Can't save ${shown}: the folder doesn't exist.`);
      else if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') problem(`Can't save ${shown}. Is it open in another app, or is the folder read-only?`);
      else throw err;
    }
  }
  if (opts.insights) for (const out of outputs) io.stderr(insights(out.result, paint));

  if (failed.length > 0 || saveFailed) return EXIT.failed;
  if (opts.strict && unverified > 0) {
    problem(`--strict: the balances don't confirm ${unverified} of ${files.length} statement${files.length === 1 ? '' : 's'}.`);
    return EXIT.unverified;
  }
  return EXIT.ok;
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

function readArgs(argv: string[]) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        csv: { type: 'boolean' },
        excel: { type: 'boolean' },
        json: { type: 'boolean' },
        ofx: { type: 'boolean' },
        qif: { type: 'boolean' },
        output: { type: 'string', short: 'o' },
        separate: { type: 'boolean' },
        force: { type: 'boolean' },
        insights: { type: 'boolean' },
        quiet: { type: 'boolean', short: 'q' },
        password: { type: 'string' },
        'date-order': { type: 'string' },
        currency: { type: 'string' },
        account: { type: 'string' },
        strict: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (err) {
    // "Unknown option '--xls'. To specify a positional…": the first sentence is the useful one.
    throw new UsageError(message(err).split(/(?<=['"])\. /)[0]!.replace(/\.?$/, '.'));
  }
}

function pickFormat(opts: Partial<Record<Format, boolean>> & { output?: string }): Format {
  const chosen = FORMATS.filter((f) => opts[f]);
  if (chosen.length > 1) throw new UsageError(`Pick one format, not ${chosen.map((f) => `--${f}`).join(' and ')}.`);
  if (chosen[0]) return chosen[0];
  const ext = extname(opts.output ?? '').toLowerCase();
  return FORMATS.find((f) => EXTENSION[f] === ext) ?? 'csv';
}

/** Files, folders and simple wildcards (Windows shells pass "*.pdf" through as it is). */
async function findPdfs(args: string[], cwd: string): Promise<string[]> {
  const found = new Set<string>();
  const pdfsIn = async (dir: string, match: (name: string) => boolean) =>
    (await readdir(dir, { withFileTypes: true }))
      .filter((e) => !e.isDirectory() && /\.pdf$/i.test(e.name) && match(e.name))
      .map((e) => join(dir, e.name))
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

  for (const arg of args) {
    const path = resolve(cwd, arg);
    const info = await stat(path).catch(() => undefined);
    let matches: string[];
    if (info?.isDirectory()) {
      matches = await pdfsIn(path, () => true);
      if (matches.length === 0) throw new UsageError(`There are no PDFs in ${arg}.`);
    } else if (info) {
      matches = [path];
    } else if (/[*?]/.test(basename(path))) {
      const re = new RegExp(
        `^${basename(path).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`,
        'i',
      );
      matches = await pdfsIn(dirname(path), (n) => re.test(n)).catch(() => []);
      if (matches.length === 0) throw new UsageError(`No PDFs match ${arg}.`);
    } else {
      throw new UsageError(`Can't find ${arg}.`);
    }
    for (const m of matches) found.add(m);
  }
  return [...found];
}

/** The file name, with its folder when two files share a name. */
function displayName(path: string, all: string[]): string {
  const name = basename(path);
  return all.filter((p) => basename(p) === name).length > 1 ? join(basename(dirname(path)), name) : name;
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** The scan reader is started for the first page that needs it, and shared by every file. */
function scanReading(io: Io, say: (text: string) => void) {
  let starting: Promise<ScanReader | undefined> | undefined;
  return {
    forFile() {
      const unread = new Set<number>();
      const ocr: OcrEngine = async (page, at) => {
        const reader = await (starting ??= io.loadScanReader?.() ?? Promise.resolve(undefined));
        if (!reader) {
          unread.add(at.page);
          return { words: [], scale: 1 };
        }
        say(`Reading scanned page ${at.page} of ${at.pages}…`);
        return reader.ocr(page, at);
      };
      return { ocr, unread };
    },
    close: async () => (await starting?.catch(() => undefined))?.close(),
  };
}

function scanHelp(path: string, cwd: string): string {
  const shown = relative(cwd, path) || path;
  return [
    'This PDF is a scan: its pages are pictures, with no text in them.',
    '  Reading it needs three more packages (about 100 MB, once). It still runs on this computer:',
    `    ${SCAN_COMMAND} "${shown}"`,
    '  Or open it on https://yuvraj-ships.github.io/Openstatement/ which reads scans without installing anything.',
  ].join('\n');
}

/** Parse one PDF, trying passwords that already worked before asking for a new one. */
async function open(
  data: Uint8Array,
  name: string,
  pdfjs: PdfJsLike,
  passwords: string[],
  io: Io,
  ocr: OcrEngine,
  options: { dateOrder?: DateOrder; currency?: string; accountType?: AccountType },
): Promise<ParseResult> {
  const attempt = async (password?: string) => {
    try {
      return await parsePdf(data, { pdfjs, ocr, ...(password ? { password } : {}), ...options });
    } catch (err) {
      if (err instanceof PdfPasswordError) return undefined;
      if ((err as { name?: string })?.name === 'InvalidPDFException') throw new Error('This PDF is damaged and can\'t be opened.');
      throw err;
    }
  };

  for (const p of [undefined, ...passwords]) {
    const result = await attempt(p);
    if (result) return result;
  }
  for (let tries = 0; tries < 3; tries++) {
    const typed = await io.askPassword?.(tries === 0 ? `Password for ${name}: ` : 'That password didn\'t work. Try again: ');
    if (!typed) break;
    const result = await attempt(typed);
    if (result) {
      passwords.push(typed);
      return result;
    }
  }
  throw new Error(
    passwords.length > 0
      ? 'This PDF is protected and the password didn\'t work.'
      : 'This PDF is password protected. Add --password, or set OPENSTATEMENT_PASSWORD.',
  );
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/** `several`: more than one PDF was given. Names and JSON shape follow that, even if only one could be read. */
function merge(statements: Statement[], several: boolean, format: Format, output: string | undefined, io: Io, say: (t: string) => void) {
  const target = output && output !== '-' ? resolve(io.cwd, output) : undefined;
  if (!several) {
    const s = statements[0]!;
    return { result: s.result, text: render(statements, s.result, format, false), path: target ?? nextTo(s.path, format) };
  }

  const currencies = [...new Set(statements.map((s) => s.result.meta.currency).filter(Boolean))];
  if (currencies.length > 1) {
    throw new UsageError(
      `These statements use different currencies (${currencies.join(', ')}), so adding them together would be wrong. Use --separate to get one file each.`,
    );
  }
  const accounts = new Set(statements.map((s) => s.result.meta.accountType));
  const mixed = accounts.size > 1;
  if (mixed && (format === 'ofx' || format === 'qif')) {
    throw new UsageError(
      `There are bank and credit card statements here, and an ${format.toUpperCase()} file holds one account. Use --separate to get one file each.`,
    );
  }
  const merged = mergeStatements(statements.map((s) => ({ name: s.name, transactions: s.result.transactions })));
  if (merged.duplicatesRemoved > 0) {
    say(`${merged.duplicatesRemoved} repeated row${merged.duplicatesRemoved === 1 ? '' : 's'} in overlapping statements removed.`);
  }
  const byDate = [...statements].sort((a, b) => (span(a.result)[1] < span(b.result)[1] ? -1 : 1));
  const { openingBalance: _open, closingBalance: _close, accountType, ...meta } = byDate[byDate.length - 1]!.result.meta;
  const opening = mixed ? undefined : byDate[0]!.result.meta.openingBalance;
  const closing = mixed ? undefined : byDate[byDate.length - 1]!.result.meta.closingBalance;
  const result: ParseResult = {
    transactions: merged.transactions,
    meta: {
      ...meta,
      ...(mixed || !accountType ? {} : { accountType }),
      ...(currencies[0] ? { currency: currencies[0] } : {}),
      ...(opening !== undefined ? { openingBalance: opening } : {}),
      ...(closing !== undefined ? { closingBalance: closing } : {}),
    },
  };
  return { result, text: render(statements, result, format, true), path: target ?? join(io.cwd, `statements${EXTENSION[format]}`) };
}

function render(statements: Statement[], result: ParseResult, format: Format, several: boolean): string {
  if (format === 'ofx') return toOFX(result);
  if (format === 'qif') return toQIF(result.transactions, result.meta.accountType ? { accountType: result.meta.accountType } : {});
  if (format === 'excel') {
    const comma = result.meta.numberFormat.decimal === ',';
    return toCSV(result.transactions, { bom: true, delimiter: comma ? ';' : ',', decimalComma: comma });
  }
  if (format === 'csv') return toCSV(result.transactions);
  if (!several) return `${toJSON(result)}\n`;
  // Merged: the checks belong to each statement, so they are listed per file.
  return `${JSON.stringify(
    {
      generator: 'openstatement',
      currency: result.meta.currency,
      statements: statements.map(({ name, result: { transactions, meta } }) => ({
        file: name,
        accountType: meta.accountType,
        transactions: transactions.length,
        openingBalance: meta.openingBalance,
        closingBalance: meta.closingBalance,
        balanceCheck: meta.balanceCheck,
        confidence: meta.confidence,
        scannedPages: meta.scannedPages,
        warnings: meta.warnings,
      })),
      transactions: result.transactions,
    },
    null,
    2,
  )}\n`;
}

function nextTo(pdf: string, format: Format): string {
  return join(dirname(pdf), basename(pdf, extname(pdf)) + EXTENSION[format]);
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

/** Do the balances printed on the statement confirm what was read? */
export function verdict(meta: ParseResult['meta']): { state: 'ok' | 'unknown' | 'bad'; text: string } {
  const { checked, matched, total, unconfirmed } = meta.balanceCheck;
  const card = meta.accountType === 'card';
  if (matched < checked) return { state: 'bad', text: `Only ${matched} of ${checked} running balances add up. Please check the rows.` };
  if (total && !total.matched) return { state: 'bad', text: `The transactions don't add up to the ${card ? 'new' : 'closing'} balance. Please check the rows.` };
  if (unconfirmed) return { state: 'unknown', text: `The balances confirm all but ${unconfirmed} amount${unconfirmed === 1 ? '' : 's'}.` };
  if (checked > 0) return { state: 'ok', text: checked === 1 ? 'The running balance adds up.' : `All ${checked} running balances add up.` };
  if (total) return { state: 'ok', text: card ? 'Previous balance, payments and purchases add up to the new balance.' : 'Opening balance + every transaction = closing balance.' };
  return { state: 'unknown', text: 'This statement has no balances to check against. Please look the rows over.' };
}

function span(r: ParseResult): [string, string] {
  const dates = r.transactions.map((t) => t.date).sort();
  return [dates[0] ?? '', dates[dates.length - 1] ?? ''];
}

function summary(r: ParseResult): string {
  const [from, to] = span(r);
  const sum = (sign: 1 | -1) => r.transactions.reduce((s, t) => (t.amount * sign > 0 ? s + Math.round(t.amount * 100) : s), 0) / 100;
  const n = r.transactions.length;
  const cur = r.meta.currency;
  if (r.meta.accountType === 'card') {
    return `credit card, ${n} transaction${n === 1 ? '' : 's'}, ${from} to ${to}, spent ${money(-sum(-1), cur)}, paid or refunded ${money(sum(1), cur)}`;
  }
  return `${n} transaction${n === 1 ? '' : 's'}, ${from} to ${to}, in ${money(sum(1), r.meta.currency)}, out ${money(-sum(-1), r.meta.currency)}`;
}

function money(n: number, currency?: string): string {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const options: Intl.NumberFormatOptions = currency
    ? { style: 'currency', currency, currencyDisplay: 'code' }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return new Intl.NumberFormat(locale, options).format(n).replace(/\u00a0/g, ' ');
}

function insights(r: ParseResult, paint: ReturnType<typeof painter>): string {
  const i = getInsights(r.transactions);
  const cash = (n: number) => money(n, r.meta.currency);
  const table = (rows: string[][]) => {
    const widths = rows[0]!.map((_, c) => Math.max(...rows.map((row) => row[c]!.length)));
    return rows.map((row) => `  ${row.map((cell, c) => (c === 0 ? cell.padEnd(widths[c]!) : cell.padStart(widths[c]!))).join('  ')}`);
  };
  const out = ['', paint.bold('Month by month'), ...table([['', 'in', 'out', 'net'], ...i.months.map((m) => [m.month, cash(m.moneyIn), cash(m.moneyOut), cash(m.net)])])];
  if (i.topCategory) {
    out.push('', `${paint.bold('Biggest category')}  ${i.topCategory.category}, ${cash(i.topCategory.amount)} (${Math.round(i.topCategory.share)}% of spending)`);
  }
  if (i.recurring.length > 0) {
    out.push('', paint.bold('Repeating payments'), ...table(i.recurring.map((p) => [p.name.slice(0, 40), `${cash(p.amount)} a month`, `${cash(p.perYear)} a year`])));
  }
  return `${out.join('\n')}\n`;
}

function painter(on: boolean) {
  const wrap = (code: number) => (s: string) => (on ? `\u001b[${code}m${s}\u001b[0m` : s);
  return { bold: wrap(1), red: wrap(31), green: wrap(32), yellow: wrap(33) };
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
