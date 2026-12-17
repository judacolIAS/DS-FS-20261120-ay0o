import { DataSource } from 'typeorm';
import { loadEnv } from '../../src/config/load-env';
import { buildDataSourceOptions } from '../../src/database/database.config';

/** Applies pending migrations to the isolated test database (never the dev one). */
export default async function globalSetup(): Promise<void> {
  process.env.NODE_ENV = 'test';
  const dataSource = new DataSource(buildDataSourceOptions(loadEnv()));
  await dataSource.initialize();
  try {
    await dataSource.runMigrations();
  } finally {
    await dataSource.destroy();
  }
}
