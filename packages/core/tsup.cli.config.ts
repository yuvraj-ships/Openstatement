import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

// The `npx openstatement` command. pdf.js is bundled in, so there is nothing else to install.
export default defineConfig({
  entry: { cli: 'src/cli/bin.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  splitting: false,
  minify: true,
  clean: false,
  noExternal: [/^pdfjs-dist/],
  // Only used for scans, and only if they are installed next to openstatement.
  external: ['tesseract.js', '@tesseract.js-data/eng', '@napi-rs/canvas'],
  define: { __VERSION__: JSON.stringify(version) },
  banner: {
    js: '#!/usr/bin/env node\n/* Includes pdf.js, Copyright Mozilla Foundation, licensed under Apache-2.0 (see LICENSE-pdfjs): https://github.com/mozilla/pdf.js */',
  },
});
