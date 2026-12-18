import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { cpus, platform, release, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import { setTimeout as esperar } from 'node:timers/promises';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { sembrar } from '../../src/database/seed/seed';
import { firmarJwt } from '../../src/pedidos/auth/jwt-hs256';
import { assertIsolatedTestDatabase } from '../support/database';
import {
  ASESORA_LECTURA,
  codigoAsesoraEscritura,
  crearFixtureRendimiento,
  PEDIDOS_FIXTURE,
} from './fixture-rendimiento';

/**
 * Medición reproducible (HTTP real contra la base `_test`):  pnpm perf
 *
 * Fase 1 — carga modelada de 1.200 tabletas ACTIVAS (modelo abierto con tiempo de reflexión):
 *   cada tableta repite {pensar ~ Exponencial(media PERF_REFLEXION_S) → una petición}; la petición es
 *   un registro (POST) con probabilidad PERF_PROPORCION_ESCRITURA y si no una consulta de resumen (GET).
 *   Tabletas activas != peticiones simultáneas: con 1.200 tabletas y 30 s de reflexión la tasa es
 *   ≈ 40 peticiones/s y las simultáneas son ≈ tasa × latencia (ley de Little); se mide el máximo observado.
 * Fase 2 — saturación (bucle cerrado, sin reflexión) con PERF_SAT_CONCURRENCIA peticiones simultáneas.
 *
 * Variables (por defecto): PERF_TABLETAS (1200), PERF_REFLEXION_S (30), PERF_PROPORCION_ESCRITURA (0.15),
 * PERF_DURACION_S (60), PERF_ASESORAS_ESCRITURA (200; 1 = peor caso de bloqueo), PERF_SAT_RESUMENES (2000),
 * PERF_SAT_PEDIDOS (300), PERF_SAT_CONCURRENCIA (50), PERF_SEMILLA (42, generador pseudoaleatorio).
 * Cliente y servidor comparten proceso, CPU y base en esta máquina: no hay red real.
 */
const numero = (nombre: string, porDefecto: number): number =>
  Number(process.env[nombre] ?? porDefecto);

/** mulberry32: determinista para repetir la misma secuencia de tiempos y tipos de petición. */
function generador(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentil(ordenadas: number[], p: number): number {
  const indice = Math.min(ordenadas.length - 1, Math.ceil((p / 100) * ordenadas.length) - 1);
  return ordenadas[indice] ?? 0;
}

interface Muestras {
  duraciones: number[];
  porEstado: Map<number, number>;
}
const nuevasMuestras = (): Muestras => ({ duraciones: [], porEstado: new Map() });

function resumir(m: Muestras, estadoEsperado: number) {
  const ordenadas = [...m.duraciones].sort((a, b) => a - b);
  const total = m.duraciones.length;
  const esperados = m.porEstado.get(estadoEsperado) ?? 0;
  return {
    peticiones: total,
    estadoEsperado,
    conEstadoEsperado: esperados,
    otrosEstados: Object.fromEntries([...m.porEstado].filter(([s]) => s !== estadoEsperado)),
    p50_ms: Number(percentil(ordenadas, 50).toFixed(1)),
    p95_ms: Number(percentil(ordenadas, 95).toFixed(1)),
    p99_ms: Number(percentil(ordenadas, 99).toFixed(1)),
    max_ms: Number((ordenadas.at(-1) ?? 0).toFixed(1)),
  };
}

async function medir(
  m: Muestras,
  peticion: () => Promise<Response>,
  enVuelo: { n: number; max: number },
) {
  enVuelo.n++;
  enVuelo.max = Math.max(enVuelo.max, enVuelo.n);
  const t0 = performance.now();
  try {
    const res = await peticion();
    await res.arrayBuffer();
    m.duraciones.push(performance.now() - t0);
    m.porEstado.set(res.status, (m.porEstado.get(res.status) ?? 0) + 1);
  } catch {
    m.duraciones.push(performance.now() - t0);
    m.porEstado.set(0, (m.porEstado.get(0) ?? 0) + 1); // 0 = error de red/cliente
  } finally {
    enVuelo.n--;
  }
}

async function contar(db: DataSource, sql: string, parametros: unknown[] = []): Promise<number> {
  const filas = await db.query<{ n: string }[]>(sql, parametros);
  return Number(filas[0]?.n ?? Number.NaN);
}

async function main(): Promise<void> {
  const tabletas = numero('PERF_TABLETAS', 1200);
  const reflexionMs = numero('PERF_REFLEXION_S', 30) * 1000;
  const proporcionEscritura = numero('PERF_PROPORCION_ESCRITURA', 0.15);
  const duracionMs = numero('PERF_DURACION_S', 60) * 1000;
  const asesorasEscritura = numero('PERF_ASESORAS_ESCRITURA', 200);

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  const db = app.get(DataSource);
  try {
    await assertIsolatedTestDatabase(db);
    await sembrar(db); // semilla original intacta: A-10587 con 412 pedidos
    await crearFixtureRendimiento(db, asesorasEscritura);
    const enSemilla = await contar(
      db,
      "SELECT count(*) AS n FROM pedido WHERE asesora_codigo = 'A-10587'",
    );
    const enFixture = await contar(
      db,
      'SELECT count(*) AS n FROM pedido WHERE asesora_codigo = $1',
      [ASESORA_LECTURA],
    );
    if (enSemilla !== 412 || enFixture !== PEDIDOS_FIXTURE) {
      throw new Error(`Datos de medición inesperados: A-10587=${enSemilla}, fixture=${enFixture}`);
    }
    const antes = await contar(db, 'SELECT count(*) AS n FROM pedido');

    const direccion = app.getHttpServer().address() as { port: number };
    const base = `http://127.0.0.1:${direccion.port}/api/v1/campanas/C14-2026`;
    const token = firmarJwt(
      { sub: 'perf', rol: 'lider', zona: 'Z-112', exp: Math.floor(Date.now() / 1000) + 7200 },
      process.env.JWT_SECRET ?? '',
    );
    const cabeceras = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const resumen = () =>
      fetch(`${base}/asesoras/${ASESORA_LECTURA}/resumen`, { headers: cabeceras });
    let secuencia = 0;
    const registro = (asesora: string) => () =>
      fetch(`${base}/pedidos`, {
        method: 'POST',
        headers: { ...cabeceras, 'Idempotency-Key': `perf-${Date.now()}-${secuencia++}` },
        body: JSON.stringify({
          codigoAsesora: asesora,
          lineas: [
            { codigoProducto: 'P-3301', cantidad: 2 },
            { codigoProducto: 'P-3517', cantidad: 1 },
            { codigoProducto: 'AV-901', cantidad: 1 },
          ],
        }),
      });

    await Promise.all(Array.from({ length: 20 }, resumen)); // calentamiento (no se mide)

    // ---- Fase 1: 1.200 tabletas activas con tiempo de reflexión ----
    const lecturas = nuevasMuestras();
    const escrituras = nuevasMuestras();
    const enVuelo = { n: 0, max: 0 };
    const fin = performance.now() + duracionMs;
    // La espera nunca excede el fin de la fase: la cola de la exponencial no alarga la medición.
    const acotada = (ms: number) => Math.min(ms, Math.max(0, fin - performance.now()));
    const inicioFase1 = performance.now();
    await Promise.all(
      Array.from({ length: tabletas }, async (_, tableta) => {
        const azar = generador(numero('PERF_SEMILLA', 42) + tableta + 1);
        await esperar(acotada(azar() * reflexionMs)); // arranque escalonado: sin pico artificial
        while (performance.now() < fin) {
          if (azar() < proporcionEscritura) {
            const asesora = codigoAsesoraEscritura(tableta % asesorasEscritura);
            await medir(escrituras, registro(asesora), enVuelo);
          } else {
            await medir(lecturas, resumen, enVuelo);
          }
          await esperar(acotada(-Math.log(1 - azar()) * reflexionMs)); // reflexión ~ Exponencial
        }
      }),
    );
    const segundosFase1 = (performance.now() - inicioFase1) / 1000;
    const totalFase1 = lecturas.duraciones.length + escrituras.duraciones.length;

    // ---- Fase 2: saturación (bucle cerrado) ----
    const satConcurrencia = numero('PERF_SAT_CONCURRENCIA', 50);
    const bucleCerrado = async (
      total: number,
      peticion: (i: number) => () => Promise<Response>,
    ) => {
      const m = nuevasMuestras();
      const vuelo = { n: 0, max: 0 };
      let siguiente = 0;
      const t0 = performance.now();
      await Promise.all(
        Array.from({ length: satConcurrencia }, async () => {
          while (siguiente < total) {
            await medir(m, peticion(siguiente++), vuelo);
          }
        }),
      );
      return { m, rps: Math.round(total / ((performance.now() - t0) / 1000)) };
    };
    const satLecturas = await bucleCerrado(numero('PERF_SAT_RESUMENES', 2000), () => resumen);
    const satEscrituras = await bucleCerrado(numero('PERF_SAT_PEDIDOS', 300), (i) =>
      registro(codigoAsesoraEscritura(i % asesorasEscritura)),
    );

    const creados =
      (escrituras.porEstado.get(201) ?? 0) + (satEscrituras.m.porEstado.get(201) ?? 0);
    const despues = await contar(db, 'SELECT count(*) AS n FROM pedido');
    const rechazosCupo =
      (escrituras.porEstado.get(409) ?? 0) + (satEscrituras.m.porEstado.get(409) ?? 0);

    const informe = {
      entorno: {
        node: process.version,
        so: `${platform()} ${release()}`,
        cpus: cpus().length,
        memoriaGiB: Math.round(totalmem() / 2 ** 30),
        base: 'PostgreSQL en Docker, misma máquina, base _test',
        poolMaximo: process.env.DB_POOL_MAX ?? '10 (por defecto)',
        clienteYServidorEnElMismoProceso: true,
      },
      datos: {
        semilla: 'A-10587 con exactamente 412 pedidos (sin tocar)',
        fixtureLectura: `${ASESORA_LECTURA}: empresaria con exactamente ${PEDIDOS_FIXTURE} pedidos (aislada)`,
        asesorasEscritura,
        pedidosAntes: antes,
        pedidosDespues: despues,
        pedidosCreadosPorPOST201: creados,
        coherente: despues - antes === creados,
      },
      modeloDeCarga: {
        tabletasActivas: tabletas,
        reflexionMediaSegundos: reflexionMs / 1000,
        proporcionEscritura,
        duracionSegundos: duracionMs / 1000,
        tasaTeoricaPeticionesPorSegundo: Number((tabletas / (reflexionMs / 1000)).toFixed(1)),
      },
      fase1CargaModelada: {
        tasaObservadaPeticionesPorSegundo: Number((totalFase1 / segundosFase1).toFixed(1)),
        maximoPeticionesSimultaneasObservado: enVuelo.max,
        resumenGET: { ...resumir(lecturas, 200), objetivoP95_ms: 300 },
        registroPOST: { ...resumir(escrituras, 201), objetivoP95_ms: 500 },
      },
      fase2Saturacion: {
        concurrencia: satConcurrencia,
        resumenGET: { ...resumir(satLecturas.m, 200), rps: satLecturas.rps, objetivoP95_ms: 300 },
        registroPOST: {
          ...resumir(satEscrituras.m, 201),
          rps: satEscrituras.rps,
          objetivoP95_ms: 500,
        },
      },
      rechazosPorCupo409: rechazosCupo,
    };
    process.stdout.write(`${JSON.stringify(informe, null, 2)}\n`);

    const invalidos =
      lecturas.duraciones.length -
      (lecturas.porEstado.get(200) ?? 0) +
      (escrituras.duraciones.length - (escrituras.porEstado.get(201) ?? 0)) +
      (satLecturas.m.duraciones.length - (satLecturas.m.porEstado.get(200) ?? 0)) +
      (satEscrituras.m.duraciones.length - (satEscrituras.m.porEstado.get(201) ?? 0));
    if (invalidos > 0 || !informe.datos.coherente) {
      throw new Error(
        `La medición no es válida: ${invalidos} respuestas inesperadas (ver informe).`,
      );
    }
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
