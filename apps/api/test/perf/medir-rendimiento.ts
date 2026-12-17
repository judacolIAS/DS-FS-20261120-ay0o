import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { cpus, platform, release, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { sembrar } from '../../src/database/seed/seed';
import { firmarJwt } from '../../src/pedidos/auth/jwt-hs256';
import { assertIsolatedTestDatabase } from '../support/database';

/**
 * Medición reproducible (HTTP real contra la base `_test`):  pnpm perf
 * Variables opcionales: PERF_RESUMENES (2000), PERF_RESUMEN_CONCURRENCIA (50),
 * PERF_PEDIDOS (300), PERF_PEDIDOS_CONCURRENCIA (20).
 * No simula 1.200 tabletas ni la red: mide el servidor en esta máquina con la concurrencia indicada.
 */
const entero = (nombre: string, porDefecto: number): number =>
  Number(process.env[nombre] ?? porDefecto);

function percentil(ordenadas: number[], p: number): number {
  const indice = Math.min(ordenadas.length - 1, Math.ceil((p / 100) * ordenadas.length) - 1);
  return ordenadas[indice] ?? 0;
}

async function ejecutar(
  total: number,
  concurrencia: number,
  peticion: (i: number) => Promise<Response>,
  estadoEsperado: number,
) {
  const duraciones: number[] = [];
  let siguiente = 0;
  let inesperados = 0;
  const inicio = performance.now();
  await Promise.all(
    Array.from({ length: concurrencia }, async () => {
      while (siguiente < total) {
        const i = siguiente++;
        const t0 = performance.now();
        const res = await peticion(i);
        await res.arrayBuffer();
        duraciones.push(performance.now() - t0);
        if (res.status !== estadoEsperado) {
          inesperados++;
        }
      }
    }),
  );
  const segundos = (performance.now() - inicio) / 1000;
  const ordenadas = duraciones.sort((a, b) => a - b);
  return {
    peticiones: total,
    concurrencia,
    inesperados,
    rps: Math.round(total / segundos),
    p50_ms: Number(percentil(ordenadas, 50).toFixed(1)),
    p95_ms: Number(percentil(ordenadas, 95).toFixed(1)),
    p99_ms: Number(percentil(ordenadas, 99).toFixed(1)),
    max_ms: Number((ordenadas.at(-1) ?? 0).toFixed(1)),
  };
}

async function main(): Promise<void> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  const db = app.get(DataSource);
  try {
    await assertIsolatedTestDatabase(db);
    await sembrar(db);
    // A-10587 queda con 450 pedidos (412 sembrados + 38) como pide el enunciado; cupo ampliado solo aquí.
    await db.query(`
      INSERT INTO pedido (campana, asesora_codigo, lineas, valor_productos, valor_ayudas_venta)
      SELECT 'C14-2026', 'A-10587',
             '[{"codigoProducto":"P-3301","tipo":"producto","precioUnitario":100000,"cantidad":1}]'::jsonb, 100000, 0
        FROM generate_series(1, 38)`);
    await db.query(
      "UPDATE asesora SET cupo_credito = 2000000000 WHERE codigo IN ('A-10587', 'A-20977')",
    );

    const direccion = app.getHttpServer().address() as { port: number };
    const base = `http://127.0.0.1:${direccion.port}/api/v1/campanas/C14-2026`;
    const token = firmarJwt(
      { sub: 'perf', rol: 'lider', zona: 'Z-112', exp: Math.floor(Date.now() / 1000) + 3600 },
      process.env.JWT_SECRET ?? '',
    );
    const cabeceras = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const resumen = () => fetch(`${base}/asesoras/A-10587/resumen`, { headers: cabeceras });
    await Promise.all(Array.from({ length: 20 }, resumen)); // calentamiento (no se mide)
    const resumenes = await ejecutar(
      entero('PERF_RESUMENES', 2000),
      entero('PERF_RESUMEN_CONCURRENCIA', 50),
      resumen,
      200,
    );

    const pedidos = await ejecutar(
      entero('PERF_PEDIDOS', 300),
      entero('PERF_PEDIDOS_CONCURRENCIA', 20),
      (i) =>
        fetch(`${base}/pedidos`, {
          method: 'POST',
          headers: { ...cabeceras, 'Idempotency-Key': `perf-${Date.now()}-${i}` },
          body: JSON.stringify({
            codigoAsesora: 'A-10587',
            lineas: [
              { codigoProducto: 'P-3301', cantidad: 2 },
              { codigoProducto: 'P-3517', cantidad: 1 },
              { codigoProducto: 'AV-901', cantidad: 1 },
            ],
          }),
        }),
      201,
    );

    const informe = {
      entorno: {
        node: process.version,
        so: `${platform()} ${release()}`,
        cpus: cpus().length,
        memoriaGiB: Math.round(totalmem() / 2 ** 30),
        base: 'PostgreSQL 17 en Docker, misma máquina, base _test',
        poolMaximo: process.env.DB_POOL_MAX ?? '10 (por defecto)',
      },
      datos: {
        asesoraResumen: 'A-10587 con 450 pedidos',
        registro: 'A-10587 (un solo bloqueo de fila)',
      },
      resumen: { ...resumenes, objetivoP95_ms: 300 },
      registro: { ...pedidos, objetivoP95_ms: 500 },
    };
    process.stdout.write(`${JSON.stringify(informe, null, 2)}\n`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `Medición fallida: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
