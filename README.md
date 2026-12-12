<div align="center">

<img src="apps/web/public/favicon.svg" width="64" height="64" alt="" />

# OpenStatement

**Turn any bank or credit card statement PDF into clean CSV, Excel, OFX or QIF — 100% in your browser.**

Any bank · any country · free forever · your statement never leaves your device

[**Try it →**](https://yuvraj-ships.github.io/Openstatement/) · [Use the command](#use-it-from-the-terminal) · [Use the library](#use-it-as-a-library) · [Add your bank](CONTRIBUTING.md#add-your-bank-in-5-minutes)

[![CI](https://github.com/yuvraj-ships/Openstatement/actions/workflows/ci.yml/badge.svg)](https://github.com/yuvraj-ships/Openstatement/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/openstatement.svg?color=d9541e)](https://www.npmjs.com/package/openstatement)
[![License: MIT](https://img.shields.io/badge/license-MIT-teal.svg)](LICENSE)

</div>

---

## Why

Banks hand you PDFs. Budgeting apps, spreadsheets and accountants want data. The tools that convert one into the other are usually **paid** and usually make you **upload your bank statement to someone's server**.

OpenStatement does it for free, on your own device. The web app ships with a Content-Security-Policy that **blocks all connections to other servers**, so it technically *cannot* upload your file.

## Features

- 🌍 **Works with any bank** — no per-bank code needed. It finds the transaction table on its own.
- 📅 **Understands world formats** — `DD/MM/YYYY`, `MM/DD/YYYY`, `YYYY-MM-DD`, `05 Jan 2026`, `5. Dez.`, `1,234.56`, `1.234,56`, `1 234,56`, `12,34,567.89`, currencies with no decimals (JPY, KRW)…
- 🗣️ **Multilingual column headers** — English, German, French, Spanish, Italian, Portuguese, Dutch.
- ✅ **Self-checking** — uses each row's running balance to verify money in vs money out, and auto-fixes swapped columns.
- ✅ **Adds it all up** — checks that opening balance + every transaction = closing balance to the cent, even on statements with no running-balance column.
- ✅ **Finds the statement in a bundle** — if the PDF also contains an invoice or a bill of lading, only the statement pages are read.
- 🧩 **Handles messy layouts** — multi-line descriptions, multi-page statements, newest-first order, rows without dates, value dates, `DR`/`CR` markers, `(brackets)` and trailing minus signs.
- 📷 **Scanned statements** — pages that are only pictures are read on your device, then checked against the balances.
- 🔑 **Password-protected PDFs** — unlock them locally (many banks send these).
- 📤 **Exports** — CSV, Excel-friendly CSV, **OFX** and **QIF** (GnuCash, YNAB, Actual Budget, Firefly III, Quicken, MoneyMoney…), JSON.
- 🏷️ **Spending categories** — simple, transparent keyword rules anyone can extend.
- 📚 **Many months at once** — drop 12 monthly PDFs and get one list; rows repeated in overlapping downloads are removed.
- 📈 **Insights** — a month-by-month chart, your biggest category, best month for saving, and **repeating payments** (subscriptions, rent, memberships) with their yearly cost.
- 🧠 **Learns banks from the community** — fix the columns once in the app, export a tiny JSON *template*, and send a pull request.

## How it works

```
PDF ──pdf.js──▶ positioned text ──▶ find rows (date + amounts) ──▶ detect formats & columns
                                                                         │
       CSV / OFX / QIF / JSON ◀── categorize ◀── verify with running balance ◀┘
```

1. **Extract** text with its x/y position using [pdf.js](https://github.com/mozilla/pdf.js).
2. **Find transaction rows**: lines that start with a date and contain at least one amount.
3. **Detect formats**: day/month order from impossible values (`25/02` must be DMY) or, if every day is ≤ 12, from which order reads chronologically. Decimal separator by majority vote.
4. **Map columns** from the header row (multilingual keywords), or — with no header — by clustering the positions of numbers on the page.
5. **Verify** every amount against the change in running balance, flipping signs where the balance proves the columns were swapped.

## Use it from the terminal

One command, nothing to install first (needs [Node.js](https://nodejs.org) 22.13 or newer). It runs on your computer and uploads nothing.

```bash
npx openstatement statement.pdf
```

```
statement.pdf  9 transactions, 2026-01-02 to 2026-01-28, in USD 2,540.00, out USD 1,486.73
  ✓ All 9 running balances add up.
Saved statement.csv
```

| You want | Run |
| --- | --- |
| A file for Excel | `npx openstatement statement.pdf --excel` |
| A file for GnuCash, YNAB, Firefly III… | `npx openstatement statement.pdf --ofx` (or `--qif`) |
| A whole folder of months in one file | `npx openstatement ./statements` |
| One file per PDF instead | `npx openstatement ./statements --separate` |
| Monthly totals and repeating payments | `npx openstatement ./statements --insights` |
| JSON for a script | `npx openstatement statement.pdf --json -o -` |

- **Protected PDFs:** it asks for the password without showing it. In scripts, set `OPENSTATEMENT_PASSWORD`.
- **Your files are safe:** it never replaces a file that already exists unless you add `--force`.
- **For scripts:** `--strict` exits with code 3 unless the balances on the statement confirm every amount. Messages go to stderr, so piping stays clean.

`npx openstatement --help` lists every option.

## Credit cards

Card statements work the opposite way to bank statements: a plain `45.00` is money you spent, and a positive balance is money you owe. Payments are marked `-45.00`, `45.00 CR`, `+45.00`, or only by a "Payments" title, depending on the bank.

OpenStatement recognises card statements and tries each of those readings. It keeps the one where **previous balance, payments and purchases add up to the new balance to the cent**. If none does, it tells you.

- Purchases come out negative and payments positive, the same as in your bank account.
- OFX and QIF files are marked as a credit card account.
- Add your bank statement too, and paying off the card isn't counted as spending a second time.

Not recognised? Pick **Credit card** under "Fix the reading", or use `--account card`.

## Scanned statements

Some statements are pictures of pages, with no text inside. OpenStatement reads those with [Tesseract](https://github.com/naptha/tesseract.js), on your own device.

**On the website** it just works. The first scan downloads the reader (about 7 MB) from the same site, and a page then takes around 10 seconds.

**In the terminal** it needs three more packages (about 100 MB), so normal PDFs stay quick to install:

```bash
npx -p openstatement -p "tesseract.js@7" -p "@tesseract.js-data/eng" -p "@napi-rs/canvas" openstatement scan.pdf
```

Reading a picture can go wrong, so it is careful:

- Every amount is checked against the printed balances, like in any other PDF.
- If one digit is off and the balances on both sides prove what it must be, it is corrected, and you are told which one.
- If nothing confirms an amount, or an amount can't be read, it says so.
- Balances can't check dates and descriptions. Give those a quick look.

Clean scans at 200 dpi or more work well. Blurry, low-quality ones get misread more often. It knows the English alphabet only, so accents can be lost (`Wahrung` instead of `Währung`).

## Use it as a library

```bash
npm install openstatement pdfjs-dist
```

```ts
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'; // in browsers: 'pdfjs-dist'
import { readFile, writeFile } from 'node:fs/promises';
import { parsePdf, toCSV } from 'openstatement';

const result = await parsePdf(await readFile('statement.pdf'), { pdfjs });

console.log(result.transactions[0]);
// { date: '2026-01-02', description: 'ACME CORP PAYROLL', amount: 2500, balance: 4350.25, category: 'Income', page: 1 }

console.log(result.meta.confidence, result.meta.warnings);
await writeFile('statement.csv', toCSV(result.transactions));
```

| Option | Description |
| --- | --- |
| `password` | Password for protected PDFs. Throws `PdfPasswordError` if missing/wrong. |
| `ocr` | Reads pages that are pictures. See below. |
| `dateOrder` | Force `'DMY'`, `'MDY'` or `'YMD'`. |
| `numberFormat` | Force `{ decimal: ',' }` or `{ decimal: '.' }`. |
| `currency` | ISO code, e.g. `'EUR'`. Detected automatically otherwise. |
| `template` | A template object, a built-in template id, or `false` to disable auto-matching. |
| `columns` | Override the detected column layout. |
| `categorize` | Set `false` to skip categories. |

Already have the text lines (e.g. from another PDF library)? Use `parseLines(lines, options)` directly.

**Scanned statements:** pass an OCR engine. It is only called for pages without text. `tesseractOcr` wraps a Tesseract.js worker:

```ts
import { createWorker } from 'tesseract.js';
import { createCanvas } from '@napi-rs/canvas'; // in browsers: make a <canvas> and leave out toImage
import { parsePdf, tesseractOcr } from 'openstatement';

const worker = await createWorker('eng');
const ocr = tesseractOcr({ worker, createCanvas, toImage: (canvas) => canvas.toBuffer('image/png') });
const result = await parsePdf(pdf, { pdfjs, ocr });
await worker.terminate();
```

By default Tesseract.js downloads its language file from a public CDN. Your statement isn't sent, but set `langPath` if you want it fully offline.

**Several statements and insights:**

```ts
import { mergeStatements, getInsights } from 'openstatement';

const { transactions, duplicatesRemoved } = mergeStatements([
  { name: 'jan.pdf', transactions: jan.transactions },
  { name: 'feb.pdf', transactions: feb.transactions },
]);

const insights = getInsights(transactions);
insights.months;     // [{ month: '2026-01', moneyIn, moneyOut, net, count }, …]
insights.recurring;  // [{ name: 'NETFLIX.COM', amount: 15.49, months: 2, perYear: 185.88, … }]
insights.topCategory; // { category: 'Rent & Housing', amount, share }
```

## Run it locally

```bash
git clone https://github.com/yuvraj-ships/Openstatement.git
cd Openstatement
npm install
npm run dev        # web app at http://localhost:5173
npm test           # unit + end-to-end tests
npm run build      # library (packages/core/dist) + website (apps/web/dist)
```

## Project structure

```
packages/core/          the `openstatement` npm library (no runtime dependencies)
  src/parse.ts          table detection, column mapping, balance verification
  src/tokens.ts         dates, amounts and currencies in many formats
  src/headers.ts        multilingual column-header keywords
  src/categorize.ts     spending categories
  src/card.ts           credit card statements
  src/ocr.ts            scanned statements
  src/export.ts         CSV, OFX, QIF, JSON, template export
  src/cli/              the `npx openstatement` command
  src/templates/        region presets and community bank templates
  test/fixtures/        synthetic statements rendered to real PDFs for tests
apps/web/               the static web app (Vite, no framework, no backend)
```

## Testing without real statements

Nobody should commit a real bank statement. The test suite **generates PDFs from fictional banks** in several regional styles (US, UK, Irish, German, French, Spanish, Italian, Dutch, Nigerian, Indian, Singaporean, Japanese) and checks every parsed date, amount and balance. The same PDFs power the "Try a sample" buttons in the app. Run `npm run samples` to regenerate them.

## Roadmap

- [ ] More languages for column headers and months (Polish, Turkish, Indonesian, Arabic…)
- [ ] Bank templates contributed by the community
- [ ] Real `.xlsx` export
- [ ] Offline support (installable PWA)
- [ ] Scans in languages other than English

## Contributing

Contributions of every size are welcome — especially **adding your bank** or **your language**. See [CONTRIBUTING.md](CONTRIBUTING.md). Look for issues labelled [`good first issue`](https://github.com/yuvraj-ships/Openstatement/labels/good%20first%20issue).

## License

[MIT](LICENSE). Not affiliated with any bank. Always double-check exported data before relying on it.
