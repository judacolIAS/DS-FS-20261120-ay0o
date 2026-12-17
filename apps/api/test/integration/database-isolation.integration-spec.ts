import { DataSource } from 'typeorm';
import { loadEnv } from '../../src/config/load-env';
import { buildDataSourceOptions } from '../../src/database/database.config';
import { assertIsolatedTestDatabase, resetDatabase } from '../support/database';
import { deriveE2eDatabaseUrl } from '../support/e2e-database';

describe('test database isolation guards', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = new DataSource(buildDataSourceOptions(loadEnv()));
    await dataSource.initialize();
  });
  afterAll(async () => {
    await dataSource.destroy();
  });

  it('accepts the isolated test database', async () => {
    await expect(assertIsolatedTestDatabase(dataSource)).resolves.toMatch(/_test$/);
  });

  it.each(['assessment', 'assessment_testing', 'postgres', undefined])(
    'refuses destructive work on a database named %s',
    async (name) => {
      const fake = { query: () => Promise.resolve(name === undefined ? [] : [{ name }]) };
      await expect(assertIsolatedTestDatabase(fake as unknown as DataSource)).rejects.toThrow(
        /Refusing destructive operation/,
      );
      await expect(resetDatabase(fake as unknown as DataSource)).rejects.toThrow(
        /Refusing destructive operation/,
      );
    },
  );

  it('resetDatabase empties data tables but keeps the migrations table', async () => {
    await dataSource.query(
      'CREATE TABLE IF NOT EXISTS isolation_probe (id serial PRIMARY KEY, v text)',
    );
    try {
      await dataSource.query("INSERT INTO isolation_probe (v) VALUES ('x')");
      const [before] = await dataSource.query<{ n: number }[]>(
        'SELECT count(*)::int AS n FROM migrations',
      );

      await resetDatabase(dataSource);

      const [rows] = await dataSource.query<{ n: number }[]>(
        'SELECT count(*)::int AS n FROM isolation_probe',
      );
      const [after] = await dataSource.query<{ n: number }[]>(
        'SELECT count(*)::int AS n FROM migrations',
      );
      expect(rows?.n).toBe(0);
      expect(after?.n).toBe(before?.n);
    } finally {
      await dataSource.query('DROP TABLE IF EXISTS isolation_probe');
    }
  });
});

describe('deriveE2eDatabaseUrl', () => {
  it('derives a separate *_e2e_test database on the same server', () => {
    expect(deriveE2eDatabaseUrl('postgresql://u:p@localhost:5433/assessment_test')).toBe(
      'postgresql://u:p@localhost:5433/assessment_e2e_test',
    );
  });

  it('refuses a source database that is not a test database', () => {
    expect(() => deriveE2eDatabaseUrl('postgresql://u:p@localhost:5432/assessment')).toThrow(
      /_test/,
    );
  });
});
