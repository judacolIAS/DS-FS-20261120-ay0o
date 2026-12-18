import type { DataSource } from 'typeorm';

/**
 * Fixture AISLADA de rendimiento. No forma parte de la semilla del enunciado: `sembrar` sigue
 * dejando a A-10587 con exactamente 412 pedidos. Solo la medición (`pnpm perf`, base `_test`) la crea.
 *  - A-90001: empresaria con EXACTAMENTE 450 pedidos históricos; es la que se consulta (peor caso de lectura).
 *  - A-90002 .. A-9xxxx: asesoras de escritura con cupo máximo, para que los POST medidos sean 201 y no
 *    rechazos por cupo. Se reparten las escrituras entre ellas (como en producción, donde cada líder
 *    atiende a muchas asesoras) y un modo opcional las concentra en una sola para medir el bloqueo.
 */
export const ASESORA_LECTURA = 'A-90001';
export const PEDIDOS_FIXTURE = 450;
export const PRIMERA_ASESORA_ESCRITURA = 90_002;
export const CUPO_MAXIMO = 2_000_000_000; // entero de 32 bits en la tabla

export const codigoAsesoraEscritura = (indice: number): string =>
  `A-${String(PRIMERA_ASESORA_ESCRITURA + indice)}`;

export async function crearFixtureRendimiento(
  db: DataSource,
  asesorasEscritura: number,
): Promise<void> {
  await db.query(
    `INSERT INTO asesora (codigo, nombre, cedula, celular, cuenta_pago, zona, tipo, cupo_credito, saldo_pendiente)
     SELECT 'A-' || (90001 + g)::text, 'Fixture rendimiento ' || g::text, '1000000' || lpad(g::text, 3, '0'),
            '3000000' || lpad(g::text, 3, '0'), 'Cuenta fixture ' || g::text, 'Z-112',
            CASE WHEN g = 0 THEN 'empresaria' ELSE 'asesora' END, $1, 0
       FROM generate_series(0, $2) AS g`,
    [CUPO_MAXIMO, asesorasEscritura],
  );
  await db.query(
    `INSERT INTO pedido (campana, asesora_codigo, lineas, valor_productos, valor_ayudas_venta)
     SELECT 'C14-2026', $1,
            '[{"codigoProducto":"P-3301","tipo":"producto","precioUnitario":45200,"cantidad":1}]'::jsonb,
            45200, 0
       FROM generate_series(1, $2)`,
    [ASESORA_LECTURA, PEDIDOS_FIXTURE],
  );
}
