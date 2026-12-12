import { tesseractOcr, type OcrEngine } from 'openstatement';

/**
 * Reads scanned pages with Tesseract.js, inside this tab. Its files come from this site, not from a
 * public CDN, and are only downloaded the first time someone opens a scan. The worker starts from a
 * blob, so it inherits the page's Content-Security-Policy and can't contact any other server.
 */
export function scanReader(say: (text: string) => void): { ocr: OcrEngine; close(): Promise<void> } {
  let starting: ReturnType<typeof start> | undefined;
  const start = async () => {
    say('This is a scan. Getting the scan reader ready (about 7 MB, only the first time)…');
    const { createWorker } = await import('tesseract.js');
    const at = (file: string) => new URL(`ocr/${file}`, document.baseURI).href;
    const worker = await new Promise<Awaited<ReturnType<typeof createWorker>>>((resolve, reject) => {
      createWorker('eng', 1, {
        workerPath: at('worker.min.js'),
        corePath: at(''),
        langPath: at(''),
        workerBlobURL: true,
        // The browser's own cache is enough. Tesseract's copy would keep a broken download forever.
        cacheMethod: 'none',
        // createWorker never settles if the language file fails, so listen for that here.
        errorHandler: reject,
      }).then(resolve, reject);
    });
    const read = tesseractOcr({
      worker,
      createCanvas: (width, height) => Object.assign(document.createElement('canvas'), { width, height }),
    });
    return { worker, read };
  };
  return {
    ocr: async (page, at) => {
      starting ??= start();
      let reader: Awaited<typeof starting>;
      try {
        reader = await starting;
      } catch (err) {
        starting = undefined; // so trying again can work
        throw new ScanReaderError(err);
      }
      say(`Reading the scan on your device: page ${at.page} of ${at.pages}…`);
      return reader.read(page, at);
    },
    /** Frees the memory. The downloaded files stay in the browser's cache. */
    close: async () => {
      const reader = await starting?.catch(() => undefined);
      starting = undefined;
      await reader?.worker.terminate();
    },
  };
}

export class ScanReaderError extends Error {
  constructor(cause: unknown) {
    super('The scan reader could not be loaded.', { cause });
  }
}
