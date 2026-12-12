import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';

/**
 * In production builds, add a Content-Security-Policy that forbids sending data to any other
 * server. This is the technical guarantee behind "your statement never leaves your device".
 */
function contentSecurityPolicy(): Plugin {
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'openstatement-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`),
  };
}

/**
 * Serve the scan reader (Tesseract) from this site, under ocr/. By default it would come from a public
 * CDN, which the policy above blocks, and which would tell that CDN who is reading a statement.
 */
function scanReaderFiles(): Plugin {
  const require = createRequire(import.meta.url);
  const tesseract = dirname(require.resolve('tesseract.js/package.json'));
  const core = dirname(createRequire(join(tesseract, 'package.json')).resolve('tesseract.js-core/package.json'));
  const files: Record<string, string> = {
    'worker.min.js': join(tesseract, 'dist/worker.min.js'),
    'worker.min.js.LICENSE.txt': join(tesseract, 'dist/worker.min.js.LICENSE.txt'),
    'LICENSE-tesseract.txt': join(core, 'LICENSE'),
    'eng.traineddata.gz': join(dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int/eng.traineddata.gz'),
  };
  // The browser picks the fastest one it supports.
  for (const kind of ['', '-simd', '-relaxedsimd']) {
    const name = `tesseract-core${kind}-lstm.wasm.js`;
    files[name] = join(core, name);
  }
  return {
    name: 'openstatement-scan-reader',
    generateBundle() {
      for (const [name, path] of Object.entries(files)) this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readFileSync(path) });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = files[/^\/ocr\/([\w.-]+)$/.exec(req.url ?? '')?.[1] ?? ''];
        if (!path) return next();
        res.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        res.end(readFileSync(path));
      });
    },
  };
}

export default defineConfig({
  // Relative paths so the site works on GitHub Pages under any repository name.
  base: './',
  resolve: {
    alias: {
      // Use the library source directly, so `npm run dev` needs no build step.
      openstatement: fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)),
    },
  },
  plugins: [contentSecurityPolicy(), scanReaderFiles()],
  build: { target: 'es2022' },
});
