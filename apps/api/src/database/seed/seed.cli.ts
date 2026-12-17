import { DataSource } from 'typeorm';
import { loadEnv } from '../../config/load-env';
import { assertIsolatedTestDatabaseForCli } from './guard';
import { buildDataSourceOptions } from '../database.config';
import { sembrar } from './seed';

/** `pnpm db:seed` (desarrollo) y `pnpm db:seed:test` (NODE_ENV=test, base `_test`). */
async function main(): Promise<void> {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') {
    throw new Error('El seed borra datos de negocio y no se ejecuta con NODE_ENV=production.');
  }
  const dataSource = new DataSource(buildDataSourceOptions(env));
  await dataSource.initialize();
  try {
    if (env.NODE_ENV === 'test') {
      await assertIsolatedTestDatabaseForCli(dataSource);
    }
    const { pedidos } = await sembrar(dataSource);
    process.stdout.write(`Seed C14-2026 aplicado: 5 asesoras, ${pedidos} pedidos históricos.\n`);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`Seed fallido: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
