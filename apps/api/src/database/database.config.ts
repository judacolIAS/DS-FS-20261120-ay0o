import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import type { Env } from '../config/env.validation';

export type DatabaseEnv = Pick<
  Env,
  'NODE_ENV' | 'DATABASE_URL' | 'TEST_DATABASE_URL' | 'DB_POOL_MAX' | 'DB_SSL'
>;

/** Tests use the isolated test database exclusively; `validateEnv` guarantees it is set and safe. */
export function resolveDatabaseUrl(env: DatabaseEnv): string {
  const url = env.NODE_ENV === 'test' ? env.TEST_DATABASE_URL : env.DATABASE_URL;
  if (url === undefined) {
    throw new Error(`No database URL configured for NODE_ENV=${env.NODE_ENV}`);
  }
  return url;
}

/**
 * Single source of truth for the TypeORM connection, used by the Nest runtime
 * and by the migration CLI (`data-source.ts`). Schema changes happen only via
 * explicit migrations: synchronize/dropSchema/migrationsRun are fixed off.
 * Entities and migrations are discovered by glob relative to this directory,
 * so the same config works from `src` (ts-node/Jest) and `dist` (compiled).
 */
export function buildDataSourceOptions(env: DatabaseEnv): DataSourceOptions {
  return {
    type: 'postgres',
    url: resolveDatabaseUrl(env),
    ssl: env.DB_SSL,
    poolSize: env.DB_POOL_MAX,
    connectTimeoutMS: 5_000,
    applicationName: 'assessment-api',
    entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    migrationsTableName: 'migrations',
    synchronize: false,
    dropSchema: false,
    migrationsRun: false,
    logging: ['error', 'warn', 'migration'],
  };
}
