import type { DataSource } from 'typeorm';

const MIGRATIONS_TABLE = 'migrations';

type Queryable = Pick<DataSource, 'query'>;

/**
 * Destructive helpers must call this first: it asks the *live connection*
 * (not the configuration) which database it is attached to, so a wrong URL
 * can never lead to a truncate against development data.
 */
export async function assertIsolatedTestDatabase(dataSource: Queryable): Promise<string> {
  const rows = await dataSource.query<{ name: string }[]>('SELECT current_database() AS name');
  const name = rows[0]?.name;
  if (name === undefined || !name.endsWith('_test')) {
    throw new Error(
      `Refusing destructive operation: connected database "${name ?? 'unknown'}" does not end with "_test"`,
    );
  }
  return name;
}

/**
 * Empties every table in `public` except the migrations table, resetting
 * identities. For use between integration tests once entities exist.
 */
export async function resetDatabase(dataSource: Queryable): Promise<void> {
  await assertIsolatedTestDatabase(dataSource);
  const tables = await dataSource.query<{ tablename: string }[]>(
    'SELECT tablename FROM pg_tables WHERE schemaname = $1 AND tablename <> $2',
    ['public', MIGRATIONS_TABLE],
  );
  if (tables.length === 0) {
    return;
  }
  const list = tables.map(({ tablename }) => `"${tablename.replaceAll('"', '""')}"`).join(', ');
  await dataSource.query(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
