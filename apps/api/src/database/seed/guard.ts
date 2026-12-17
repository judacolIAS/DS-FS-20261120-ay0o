import type { DataSource } from 'typeorm';

/** Misma salvaguarda que las pruebas: la conexión viva debe ser una base cuyo nombre termina en `_test`. */
export async function assertIsolatedTestDatabaseForCli(dataSource: DataSource): Promise<void> {
  const [fila] = await dataSource.query<{ name: string }[]>('SELECT current_database() AS name');
  if (fila === undefined || !fila.name.endsWith('_test')) {
    throw new Error(
      `Se rechaza sembrar en "${fila?.name ?? 'desconocida'}": no termina en "_test".`,
    );
  }
}
