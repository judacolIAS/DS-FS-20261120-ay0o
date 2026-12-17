import { buildDataSourceOptions, resolveDatabaseUrl } from './database.config';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/assessment',
  TEST_DATABASE_URL: 'postgresql://u:p@localhost:5433/assessment_test',
  DB_POOL_MAX: 5,
  DB_SSL: false,
};

describe('database config', () => {
  it('never enables synchronize, dropSchema or automatic migrations', () => {
    for (const NODE_ENV of ['development', 'test', 'production'] as const) {
      expect(buildDataSourceOptions({ ...base, NODE_ENV })).toMatchObject({
        synchronize: false,
        dropSchema: false,
        migrationsRun: false,
      });
    }
  });

  it('uses the test database only when NODE_ENV=test', () => {
    expect(resolveDatabaseUrl({ ...base, NODE_ENV: 'test' })).toBe(base.TEST_DATABASE_URL);
    expect(resolveDatabaseUrl({ ...base, NODE_ENV: 'development' })).toBe(base.DATABASE_URL);
  });

  it('fails clearly when no URL is available', () => {
    expect(() =>
      resolveDatabaseUrl({ ...base, NODE_ENV: 'production', DATABASE_URL: undefined }),
    ).toThrow(/No database URL/);
  });
});
