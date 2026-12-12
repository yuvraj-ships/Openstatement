import { createRequire } from 'node:module';
import type { PdfJsLike } from '../pdf.js';

/**
 * Load pdf.js for Node. Both halves are bundled into the command-line tool, so
 * `npx openstatement` downloads one small package and nothing else.
 */
export async function loadPdfJs(): Promise<PdfJsLike> {
  const g = globalThis as Record<string, unknown>;
  // Reading text needs no drawing, but pdf.js looks for these browser classes when it loads. Scans do
  // need them, so use the real ones when the optional drawing library is installed.
  let canvas: Record<string, unknown> = {};
  try {
    canvas = createRequire(import.meta.url)('@napi-rs/canvas') as Record<string, unknown>;
  } catch {
    // Not installed. Fine for PDFs with text.
  }
  for (const name of ['DOMMatrix', 'ImageData', 'Path2D']) g[name] ??= canvas[name] ?? class {};

  // It also prints notes about the missing drawing library. Keep them out of piped output.
  const { log, warn } = console;
  console.log = console.warn = () => {};
  try {
    // Having the worker in the page makes pdf.js run it here instead of looking for a separate file.
    g.pdfjsWorker ??= await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs');
    return (await import('pdfjs-dist/legacy/build/pdf.min.mjs')) as unknown as PdfJsLike;
  } finally {
    console.log = log;
    console.warn = warn;
  }
}
