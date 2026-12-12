/**
 * Turns a synthetic statement into a "scan": each page becomes one slightly crooked, grainy JPEG
 * with no text in it, like the output of an office scanner.
 */
import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface ScanOptions {
  dpi?: number;
  /** Degrees the paper is tilted. */
  tilt?: number;
  /** 0–255: how strong the grain is. */
  noise?: number;
  /** JPEG quality, 0–100. */
  quality?: number;
}

export async function scanPdf(source: Uint8Array, { dpi = 200, tilt = 0.6, noise = 30, quality = 60 }: ScanOptions = {}): Promise<Uint8Array> {
  const task = pdfjs.getDocument({ data: source.slice(), verbosity: 0 });
  const doc = await task.promise;
  const out = await PDFDocument.create();
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: dpi / 72 });
    const [w, h] = [Math.round(viewport.width), Math.round(viewport.height)];
    const flat = createCanvas(w, h);
    await page.render({ canvas: flat as never, viewport }).promise;

    const paper = createCanvas(w, h);
    const ctx = paper.getContext('2d');
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate((tilt * Math.PI) / 180);
    ctx.globalAlpha = 0.88;
    ctx.drawImage(flat, -w / 2, -h / 2);

    const image = ctx.getImageData(0, 0, w, h);
    let seed = 42 + n;
    for (let i = 0; i < image.data.length; i += 4) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff; // same grain every time
      const grain = ((seed >> 8) % 256) / 255 - 0.5;
      for (let c = 0; c < 3; c++) image.data[i + c] = image.data[i + c]! + grain * noise;
    }
    ctx.putImageData(image, 0, 0);

    const jpg = await out.embedJpg(await paper.encode('jpeg', quality));
    out.addPage([page.view[2]!, page.view[3]!]).drawImage(jpg, { x: 0, y: 0, width: page.view[2]!, height: page.view[3]! });
  }
  await task.destroy();
  return out.save();
}
