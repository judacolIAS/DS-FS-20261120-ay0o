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
prepareE2eDatabase(url, async (dataSource) => {
  await sembrar(dataSource);
  // Solo en la base E2E: A-11002 (cupo semilla 220.000 disponibles) debe poder registrar varios pedidos de
  // prueba en Firefox; la semilla del enunciado y las pruebas de integración no cambian.
  await dataSource.query("UPDATE asesora SET cupo_credito = 5000000 WHERE codigo = 'A-11002'");
  // Asesoras exclusivas de E2E (una por proyecto de navegador) para la prueba de accesibilidad: sus pedidos no
  // alteran los conteos de las demás pruebas que corren en paralelo.
  await dataSource.query(
    `INSERT INTO asesora (codigo, nombre, cedula, celular, cuenta_pago, zona, tipo, cupo_credito, saldo_pendiente)
     SELECT 'A-8000' || g, 'Asesora E2E ' || g, '2000000' || g, '3200000' || g, 'Cuenta E2E ' || g, 'Z-112', 'asesora', 5000000, 0
       FROM generate_series(1, 5) AS g`,
  );
}).catch((error: unknown) => {
  process.stderr.write(
    `E2E database preparation failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
