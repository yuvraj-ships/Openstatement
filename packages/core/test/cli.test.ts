import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadScanReader } from '../src/cli/ocr.js';
import { loadPdfJs } from '../src/cli/pdfjs.js';
import { type Io, run, verdict } from '../src/cli/run.js';
import { creditCard, renderSamplePdf, samples } from './fixtures/samples.js';
import { scanPdf } from './fixtures/scan.js';

const protectedPdf = fileURLToPath(new URL('./fixtures/protected.pdf', import.meta.url)); // password: harbour-demo
let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'openstatement-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const put = async (id: string, name = `${id}.pdf`) => writeFileSync(join(dir, name), await renderSamplePdf([creditCard, ...samples].find((s) => s.id === id)!));
const read = (name: string) => readFileSync(join(dir, name), 'utf8');

async function cli(args: string[], more: Partial<Io> = {}) {
  let out = '';
  let err = '';
  const code = await run(args, {
    cwd: dir,
    env: {},
    stdout: (t) => void (out += t),
    stderr: (t) => void (err += t),
    color: false,
    version: '1.2.3',
    loadPdfJs,
    ...more,
  });
  return { code, out, err };
}

describe('one statement', () => {
  it('writes a CSV next to the PDF and says what it found', async () => {
    mkdirSync(join(dir, 'my statements'));
    await put('us-signed-amounts', 'my statements/January 2026.pdf');
    const r = await cli(['my statements/January 2026.pdf']);
    expect(r).toMatchObject({ code: 0, out: '' });
    expect(r.err).toContain('9 transactions, 2026-01-02 to 2026-01-28, in USD 2,540.00, out USD 1,486.73');
    expect(r.err).toContain('✓ All 9 running balances add up.');
    expect(read('my statements/January 2026.csv')).toContain('2026-01-03,STARBUCKS STORE 1184,-5.75');
  });

  it('never replaces a file unless told to', async () => {
    await put('us-signed-amounts', 'a.pdf');
    writeFileSync(join(dir, 'a.csv'), 'my edits');
    const r = await cli(['a.pdf']);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/a\.csv already exists.*--force/);
    expect(read('a.csv')).toBe('my edits');
    expect((await cli(['a.pdf', '--force'])).code).toBe(0);
    expect(read('a.csv')).toMatch(/^Date,/);
  });

  it('prints only the data with -o -', async () => {
    await put('de-comma-decimal', 'a.pdf');
    const r = await cli(['a.pdf', '--json', '-o', '-']);
    const data = JSON.parse(r.out);
    expect(data).toMatchObject({ currency: 'EUR', confidence: 1, warnings: [], balanceCheck: { total: { matched: true } } });
    expect(data.transactions).toHaveLength(6);
    expect(existsSync(join(dir, 'a.json'))).toBe(false);
  });

  it('picks the format from the output name, and writes each one', async () => {
    await put('de-comma-decimal', 'a.pdf');
    await cli(['a.pdf', '-o', 'x.ofx']);
    expect(read('x.ofx')).toContain('<CURDEF>EUR</CURDEF>');
    await cli(['a.pdf', '--qif']);
    expect(read('a.qif')).toMatch(/^!Type:Bank/);
    await cli(['a.pdf', '--excel']);
    expect(read('a.csv')).toMatch(/^\uFEFFDate;[^]*-54,32/);
  });
});

describe('several statements', () => {
  it('merges a folder, removes repeated rows and shows insights', async () => {
    for (const id of ['us-2026-01', 'us-2026-02', 'us-2026-03']) await put(id);
    const r = await cli(['.', '--insights']);
    expect(r.code).toBe(0);
    expect(r.err).toContain('2 repeated rows');
    expect(read('statements.csv').trim().split('\r\n')).toHaveLength(1 + 26);
    expect(r.err).toContain('Rent & Housing, USD 3,600.00 (79% of spending)');
    expect(r.err).toMatch(/NETFLIX\.COM +USD 15\.49 a month +USD 185\.88 a year/);
  });

  it('expands wildcards itself, for Windows', async () => {
    for (const id of ['us-2026-01', 'us-2026-02', 'uk-paid-in-out']) await put(id);
    const r = await cli(['us-*.pdf', '--json', '-o', '-', '-q']);
    expect(r.err).toBe('');
    expect(JSON.parse(r.out).statements.map((s: { file: string }) => s.file)).toEqual(['us-2026-01.pdf', 'us-2026-02.pdf']);
  });

  it('refuses to add different currencies together, but can keep them apart', async () => {
    await put('us-2026-01', 'us.pdf');
    await put('uk-paid-in-out', 'uk.pdf');
    const r = await cli(['us.pdf', 'uk.pdf']);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/different currencies \(USD, GBP\).*--separate/);
    expect((await cli(['us.pdf', 'uk.pdf', '--separate'])).code).toBe(0);
    expect(existsSync(join(dir, 'us.csv')) && existsSync(join(dir, 'uk.csv'))).toBe(true);
  });

  it('keeps going past a bad file, says what is missing and exits with 1', async () => {
    await put('us-2026-01', 'good.pdf');
    writeFileSync(join(dir, 'bad.pdf'), 'hello');
    const r = await cli(['good.pdf', 'bad.pdf', '-q']);
    expect(r.code).toBe(1);
    expect(r.err).toContain('This is not a PDF file.');
    expect(r.err).toContain('Not included: bad.pdf');
    expect(existsSync(join(dir, 'statements.csv'))).toBe(true);
  });
});

describe('credit cards', () => {
  it('says what was spent and confirms the new balance', async () => {
    await put('us-credit-card', 'card.pdf');
    const r = await cli(['card.pdf', '--ofx', '--strict']);
    expect(r.code).toBe(0);
    expect(r.err).toContain('credit card, 8 transactions, 2026-01-04 to 2026-01-29, spent USD 621.04, paid or refunded USD 343.21');
    expect(r.err).toContain('✓ Previous balance, payments and purchases add up to the new balance.');
    expect(read('card.ofx')).toContain('<CREDITCARDMSGSRSV1>');
  });

  it('merges bank and card into a CSV, but not into a file that holds one account', async () => {
    await put('us-credit-card', 'card.pdf');
    await put('us-2026-01', 'bank.pdf');
    const r = await cli(['card.pdf', 'bank.pdf', '--ofx']);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/OFX file holds one account.*--separate/);
    expect((await cli(['card.pdf', 'bank.pdf'])).code).toBe(0);
    expect(read('statements.csv').trim().split('\r\n')).toHaveLength(1 + 8 + 8);
  });
});

describe('protected PDFs', () => {
  it('asks, lets you try again, and reuses the password for the next file', async () => {
    copyFileSync(protectedPdf, join(dir, 'a.pdf'));
    copyFileSync(protectedPdf, join(dir, 'b.pdf'));
    const answers = ['wrong', 'harbour-demo'];
    const asked: string[] = [];
    const r = await cli(['a.pdf', 'b.pdf'], { askPassword: async (q) => (asked.push(q), answers.shift()) });
    expect(r.code).toBe(0);
    expect(asked).toEqual(['Password for a.pdf: ', "That password didn't work. Try again: "]);
    expect(r.err).not.toContain('harbour-demo');
  });

  it('works without a person, or explains how', async () => {
    copyFileSync(protectedPdf, join(dir, 'a.pdf'));
    expect((await cli(['a.pdf'])).err).toContain('password protected. Add --password');
    expect((await cli(['a.pdf', '--password', 'nope'])).err).toContain("the password didn't work");
    expect((await cli(['a.pdf'], { env: { OPENSTATEMENT_PASSWORD: 'harbour-demo' } })).code).toBe(0);
  });
});

describe('options', () => {
  it('explains mistakes and exits with 2', async () => {
    await put('us-signed-amounts', 'a.pdf');
    for (const [args, text] of [
      [['--xls', 'a.pdf'], "Unknown option '--xls'."],
      [['--csv', '--json', 'a.pdf'], 'Pick one format'],
      [['missing.pdf'], "Can't find missing.pdf."],
      [['x*.pdf'], 'No PDFs match'],
      [['a.pdf', '-o', 'b.pdf'], "can't be a .pdf"],
      [['a.pdf', '--date-order', 'abc'], 'DMY, MDY or YMD'],
      [['a.pdf', '--currency', 'euro'], '3-letter code'],
      [['a.pdf', '--account', 'loan'], 'bank or card'],
    ] as const) {
      const r = await cli([...args]);
      expect([args, r.code]).toEqual([args, 2]);
      expect(r.err).toContain(text);
    }
    expect((await cli([])).code).toBe(2);
    expect(await cli(['--version'])).toMatchObject({ code: 0, out: '1.2.3\n' });
    expect((await cli(['--help'])).out).toContain('Nothing is uploaded');
  });

  it('--strict passes only when the balances confirm the amounts', async () => {
    await put('us-signed-amounts', 'a.pdf');
    expect((await cli(['a.pdf', '--strict'])).code).toBe(0);
    const meta = { balanceCheck: { checked: 0, matched: 0 } } as Parameters<typeof verdict>[0];
    expect(verdict(meta).state).toBe('unknown');
    expect(verdict({ ...meta, balanceCheck: { checked: 3, matched: 2 } }).state).toBe('bad');
    expect(verdict({ ...meta, balanceCheck: { checked: 0, matched: 0, total: { expected: 1, found: 2, matched: false } } }).state).toBe('bad');
  });
});

describe('scans', () => {
  const putScan = async (name: string) => writeFileSync(join(dir, name), await scanPdf(await renderSamplePdf(samples.find((s) => s.id === 'uk-paid-in-out')!)));

  it('explains what to do when the OCR packages are not installed', async () => {
    await putScan('scan.pdf');
    for (const more of [{}, { loadScanReader: async () => undefined }]) {
      const r = await cli(['scan.pdf'], more);
      expect(r.code).toBe(1);
      expect(r.err).toContain('This PDF is a scan');
      expect(r.err).toMatch(/npx -p openstatement .*"@napi-rs\/canvas" openstatement "scan\.pdf"/);
      expect(existsSync(join(dir, 'scan.csv'))).toBe(false);
    }
  });

  it('reads them when the packages are there, starting the reader once', async () => {
    await putScan('a.pdf');
    await putScan('b.pdf');
    let started = 0;
    const r = await cli(['a.pdf', 'b.pdf', '--separate', '--strict'], { loadScanReader: () => (started++, loadScanReader()) });
    expect(r).toMatchObject({ code: 0, out: '' });
    expect(started).toBe(1);
    expect(r.err).toContain('Reading scanned page 1 of 1');
    expect(r.err).toContain('All 7 running balances add up.');
    expect(r.err).toContain('This was read from a scan');
    expect(read('a.csv')).toContain('2026-01-02,TESCO STORES 2231,-42.18');
    expect(existsSync(join(dir, 'eng.traineddata'))).toBe(false);
  }, 120_000);

  it('never loads the reader for a normal PDF', async () => {
    await put('uk-paid-in-out', 'a.pdf');
    const r = await cli(['a.pdf'], { loadScanReader: () => Promise.reject(new Error('should not load')) });
    expect(r.code).toBe(0);
  });
});
