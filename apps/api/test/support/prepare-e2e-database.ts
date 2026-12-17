import { sembrar } from '../../src/database/seed/seed';
import { prepareE2eDatabase } from './e2e-database';

/**
 * CLI used by `pnpm --filter api e2e:start`. The Playwright config injects the
 * derived `TEST_DATABASE_URL`; anything not ending in `_e2e_test` is refused.
 */
const url = process.env.TEST_DATABASE_URL;
if (url === undefined) {
  throw new Error('TEST_DATABASE_URL must be provided (set by the Playwright config)');
}
prepareE2eDatabase(url, sembrar).catch((error: unknown) => {
  process.stderr.write(
    `E2E database preparation failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
