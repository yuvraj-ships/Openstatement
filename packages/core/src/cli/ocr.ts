import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { type OcrEngine, type TesseractLike, tesseractOcr } from '../ocr.js';

/** Scans need these three packages. They are big, so they are optional and not part of openstatement. */
export const SCAN_COMMAND =
  'npx -p openstatement -p "tesseract.js@7" -p "@tesseract.js-data/eng" -p "@napi-rs/canvas" openstatement';

export interface ScanReader {
  ocr: OcrEngine;
  close(): Promise<void>;
}

interface NodeCanvas {
  toBuffer(type: 'image/png'): Uint8Array;
}

/** Start Tesseract with the language file on this computer, or undefined if the packages aren't installed. */
export async function loadScanReader(): Promise<ScanReader | undefined> {
  const require = createRequire(import.meta.url);
  type Worker = TesseractLike & { terminate(): Promise<unknown> };
  let createWorker: (lang: string, engine: number, options: object) => Promise<Worker>;
  let createCanvas: (width: number, height: number) => NodeCanvas;
  let langPath: string;
  try {
    ({ createWorker } = require('tesseract.js'));
    ({ createCanvas } = require('@napi-rs/canvas'));
    langPath = join(dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
  } catch {
    return undefined;
  }
  // Without a cache, Tesseract doesn't leave a copy of the language file in the current folder.
  // Its errors are passed on here: otherwise it would throw where nobody can catch it, or never finish.
  const worker = await new Promise<Worker>((resolve, reject) => {
    const errorHandler = (err: unknown) => reject(new Error(`The scan reader didn't start: ${String(err)}`));
    createWorker('eng', 1, { langPath, cacheMethod: 'none', errorHandler }).then(resolve, errorHandler);
  });
  return {
    ocr: tesseractOcr({ worker, createCanvas, toImage: (c) => c.toBuffer('image/png') }),
    close: async () => void (await worker.terminate()),
  };
}
