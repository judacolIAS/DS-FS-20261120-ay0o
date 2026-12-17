import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Starts the E2E API (database preparation + server) and keeps a copy of its output in
 * `test-results/api.log`, next to the traces, so a failed run (and the CI failure artifact) includes
 * the server-side view. Output still reaches the console. The file is created after Playwright has
 * cleaned `test-results/` for the run. Playwright terminates this process tree when the run ends.
 */
const logDir = resolve(import.meta.dirname, '..', '..', '..', 'test-results');
mkdirSync(logDir, { recursive: true });
const logFile = createWriteStream(resolve(logDir, 'api.log'));

const child = spawn('pnpm --filter api e2e:start', {
  shell: true,
  stdio: ['ignore', 'pipe', 'pipe'],
});
for (const [source, sink] of [
  [child.stdout, process.stdout],
  [child.stderr, process.stderr],
]) {
  source.on('data', (chunk) => {
    sink.write(chunk);
    logFile.write(chunk);
  });
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
child.on('exit', (code) => {
  logFile.end(() => process.exit(code ?? 1));
});
