import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../../src/database/database.config';

const E2E_SUFFIX = '_e2e_test';

/** `assessment_test` -> `assessment_e2e_test` (same server, separate database). */
export function deriveE2eDatabaseUrl(testDatabaseUrl: string): string {
  const url = new URL(testDatabaseUrl);
  const name = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!name.endsWith('_test')) {
    throw new Error(`TEST_DATABASE_URL database "${name}" must end with "_test"`);
  }
  url.pathname = `/${name.slice(0, -'_test'.length)}${E2E_SUFFIX}`;
  return url.toString();
}

function parseE2eUrl(e2eUrl: string): { name: string; adminUrl: string } {
  const url = new URL(e2eUrl);
  const name = decodeURIComponent(url.pathname.replace(/^\//, ''));
  // Only databases created for E2E may be dropped/created by this module.
  if (!name.endsWith(E2E_SUFFIX)) {
    throw new Error(`Refusing to manage database "${name}": it must end with "${E2E_SUFFIX}"`);
  }
  url.pathname = '/postgres';
  return { name, adminUrl: url.toString() };
}

const quoteIdent = (name: string): string => `"${name.replaceAll('"', '""')}"`;

async function withAdmin<T>(adminUrl: string, work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/** Drops (if present) and recreates the E2E database, applies all migrations and loads the deterministic campaign seed. */
export async function prepareE2eDatabase(
  e2eUrl: string,
  seed?: (dataSource: DataSource) => Promise<unknown>,
): Promise<void> {
  const { name, adminUrl } = parseE2eUrl(e2eUrl);
  await withAdmin(adminUrl, async (client) => {
    await client.query(`DROP DATABASE IF EXISTS ${quoteIdent(name)} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${quoteIdent(name)}`);
  });

  const dataSource = new DataSource(
    buildDataSourceOptions({
      NODE_ENV: 'test',
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: e2eUrl,
      DB_POOL_MAX: 2,
      DB_SSL: false,
    }),
  );
  await dataSource.initialize();
  try {
    await dataSource.runMigrations();
    await seed?.(dataSource);
  } finally {
    await dataSource.destroy();
  }
}

export async function dropE2eDatabase(e2eUrl: string): Promise<void> {
  const { name, adminUrl } = parseE2eUrl(e2eUrl);
  await withAdmin(adminUrl, (client) =>
    client.query(`DROP DATABASE IF EXISTS ${quoteIdent(name)} WITH (FORCE)`),
  );
}
