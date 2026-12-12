# openstatement

Parse bank and credit card statement PDFs from **any bank, in any country** into structured transactions, then export CSV, OFX, QIF or JSON. Runs in browsers and Node. No runtime dependencies, and no network access.

## One command

```bash
npx openstatement statement.pdf              # writes statement.csv
npx openstatement ./statements --insights    # merges a folder, shows monthly totals and subscriptions
npx openstatement statement.pdf --json -o -  # for scripts
```

Also `--excel`, `--ofx` and `--qif`. Needs Node.js 22.13 or newer. It runs on your computer and uploads nothing. `npx openstatement --help` lists every option.

## Library

```bash
npm install openstatement pdfjs-dist
```

```ts
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'; // browsers: import * as pdfjs from 'pdfjs-dist'
import { parsePdf, toCSV, toOFX } from 'openstatement';

const result = await parsePdf(pdfBytes, { pdfjs, password: optionalPassword });

result.transactions; // [{ date: '2026-01-02', description: '…', amount: -12.5, balance: 980.1, category: 'Dining', page: 1 }]
result.meta;         // { dateOrder, numberFormat, currency, columns, balanceCheck, confidence, warnings }

toCSV(result.transactions);
toOFX(result);
```

- Amounts are signed: positive means money in, negative means money out.
- Dates are ISO `YYYY-MM-DD`, sorted oldest first.
- `meta.confidence` is 1 when every running balance adds up, or when opening balance + all transactions = closing balance (`meta.balanceCheck.total`), so statements without a running-balance column are checked too.
- PDFs that bundle other documents (an invoice, a bill of lading) with the statement: only the statement pages are read, and `meta.warnings` says which pages were skipped.

Full documentation, the web app and contribution guide: see the [project README](https://github.com/yuvraj-ships/Openstatement#readme).

MIT licensed.
