import { loadScanReader } from './ocr.js';
import { loadPdfJs } from './pdfjs.js';
import { EXIT, run } from './run.js';

declare const __VERSION__: string;

/** Ask for a password on the terminal without showing what is typed. */
function askPassword(question: string): Promise<string | undefined> {
  const { stdin, stderr } = process;
  if (!stdin.isTTY || !stderr.isTTY) return Promise.resolve(undefined);
  return new Promise((done) => {
    let typed = '';
    const finish = (value: string | undefined) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stderr.write('\n');
      done(value);
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return finish(typed);
        if (ch === '\u0003') {
          finish(undefined);
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') typed = typed.slice(0, -1);
        else if (ch >= ' ') typed += ch;
      }
    };
    stderr.write(question);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.on('data', onData);
    stdin.resume();
  });
}

// `openstatement … | head` closes the pipe early; that isn't an error.
process.stdout.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EPIPE') process.exit(0);
  throw err;
});

const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  process.stderr.write(`openstatement needs Node.js 22.13 or newer, and this is ${process.versions.node}. Get it from https://nodejs.org\n`);
  process.exitCode = EXIT.failed;
} else {
  process.exitCode = await run(process.argv.slice(2), {
    cwd: process.cwd(),
    env: process.env,
    stdout: (t) => void process.stdout.write(t),
    stderr: (t) => void process.stderr.write(t),
    color: !!process.stderr.isTTY && !process.env.NO_COLOR,
    version: __VERSION__,
    loadPdfJs,
    loadScanReader,
    askPassword,
  });
  // A scan reader that failed to start can leave a thread behind that keeps the command open.
  // Let everything that was printed get through first.
  process.stdout.write('', () => process.stderr.write('', () => process.exit()));
}
