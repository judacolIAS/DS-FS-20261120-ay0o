import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runWithLock } from './run-lock.mjs';

/**
 * Entry point for every root script that runs Playwright. It takes a per-checkout lock BEFORE
 * Playwright starts, because Playwright wipes `test-results/` at startup and all runs share the
 * same ports and E2E database. Parallel workers inside one run are unaffected.
 */
const root = resolve(fileURLToPath(import.meta.url), '..', '..');
const playwrightCli = createRequire(import.meta.url).resolve('@playwright/test/cli');

runWithLock({
  lockPath: resolve(root, '.playwright-run.lock'),
  label: 'Playwright',
  command: process.execPath,
  args: [playwrightCli, ...process.argv.slice(2)],
});
