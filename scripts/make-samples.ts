/**
 * Writes the synthetic sample statements as PDFs for the web demo ("Try a sample").
 * Run: npm run samples
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { creditCard, renderSamplePdf, samples } from '../packages/core/test/fixtures/samples.ts';
import { scanPdf } from '../packages/core/test/fixtures/scan.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'apps/web/public/samples');
mkdirSync(outDir, { recursive: true });

const index = [];
/** The UK statement again, as a crooked, grainy picture. */
const scanned = {
  ...samples.find((s) => s.id === 'uk-paid-in-out')!,
  id: 'uk-scanned',
  title: 'Harbour Bank (scanned paper)',
  description: 'A crooked, grainy scan with no text in it, read on your device and checked against the balances',
};
for (const s of [creditCard, scanned, ...samples]) {
  const file = `${s.id}.pdf`;
  const pdf = await renderSamplePdf(s);
  writeFileSync(join(outDir, file), s === scanned ? await scanPdf(pdf) : pdf);
  index.push({
    id: s.id,
    file,
    country: s.country,
    currency: s.currency,
    title: s.title,
    description: s.description,
    ...(s.group ? { group: s.group } : {}),
  });
  console.log(`wrote samples/${file}`);
}
writeFileSync(join(outDir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
