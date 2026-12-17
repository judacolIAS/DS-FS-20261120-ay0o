import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { deriveE2eDatabaseUrl } from '../../../apps/api/test/support/e2e-database';

const repoRoot = resolve(__dirname, '../../..');
const envFile = resolve(repoRoot, '.env');
if (existsSync(envFile)) {
  // Does not override variables already set in the shell/CI.
  process.loadEnvFile(envFile);
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (testDatabaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is required (root .env or environment) to derive the E2E database',
  );
}

/** Dedicated ports so E2E never collides with (or talks to) the development servers. */
export const E2E_API_PORT = Number(process.env.E2E_API_PORT ?? 3100);
export const E2E_WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5180);

/** A separate `*_e2e_test` database on the disposable test PostgreSQL; never development data. */
export const E2E_DATABASE_URL = deriveE2eDatabaseUrl(testDatabaseUrl);

export const BASE_URL = `http://localhost:${E2E_WEB_PORT}`;
