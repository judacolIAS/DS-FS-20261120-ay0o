import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { ASESORAS } from '../../src/database/seed/datos-c14';
import { sembrar } from '../../src/database/seed/seed';
import { firmarJwt } from '../../src/pedidos/auth/jwt-hs256';
import { ReferenciaRepository } from '../../src/pedidos/persistencia/referencia.repository';
import { assertIsolatedTestDatabase } from '../support/database';

const CAMPANA = 'C14-2026';
const RUTA_PEDIDOS = `/api/v1/campanas/${CAMPANA}/pedidos`;
const rutaResumen = (codigo: string) => `/api/v1/campanas/${CAMPANA}/asesoras/${codigo}/resumen`;

const secreto = (): string => process.env.JWT_SECRET ?? '';
const ahora = () => Math.floor(Date.now() / 1000);

function token(zona = 'Z-112', cambios: Record<string, unknown> = {}, llave = secreto()): string {
  return firmarJwt(
    { sub: `lider-${zona}`, rol: 'lider', zona, exp: ahora() + 600, ...cambios },
    llave,
  );
}
const bearer = (zona = 'Z-112') => `Bearer ${token(zona)}`;

interface Cuerpo {
  codigo?: string;
  campos?: { campo: string; mensaje: string }[];
  cupoDisponible?: number;
  cedula?: string;
  cuentaPago?: string;
  numeroPedido?: string;
}
/** `res.body` es `any` en supertest: se tipa una sola vez aquí. */
const cuerpoDe = (res: request.Response): Cuerpo => res.body as Cuerpo;

const linea = (codigoProducto: string, cantidad = 1) => ({ codigoProducto, cantidad });
const pedido = (codigoAsesora: string, ...lineas: ReturnType<typeof linea>[]) => ({
  codigoAsesora,
  lineas,
});

describe('Pedidos de campaña (PostgreSQL real, base aislada)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  const http = () => request(app.getHttpServer());
  const registrar = (cuerpo: object, zona = 'Z-112', clave?: string) => {
    const peticion = http().post(RUTA_PEDIDOS).set('Authorization', bearer(zona)).send(cuerpo);
    return clave === undefined ? peticion : peticion.set('Idempotency-Key', clave);
  };
  const resumen = (codigo: string, zona = 'Z-112') =>
    http().get(rutaResumen(codigo)).set('Authorization', bearer(zona));
  const contarPedidos = async (codigo: string): Promise<number> => {
    const [fila] = await db.query<{ n: number }[]>(
      'SELECT count(*)::int AS n FROM pedido WHERE asesora_codigo = $1',
      [codigo],
    );
    return fila?.n ?? -1;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    await assertIsolatedTestDatabase(db);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await assertIsolatedTestDatabase(db);
    await sembrar(db);
  });

  describe('datos sembrados', () => {
    it('A-10587 tiene exactamente 412 pedidos de 4 a 8 líneas que suman 18.640.000 (410.000 en ayudas)', async () => {
      const [agregado] = await db.query<
        { pedidos: number; total: string; ayudas: string; min: number; max: number }[]
      >(
        `SELECT count(*)::int AS pedidos, sum(valor_productos + valor_ayudas_venta) AS total,
                sum(valor_ayudas_venta) AS ayudas,
                min(jsonb_array_length(lineas))::int AS min, max(jsonb_array_length(lineas))::int AS max
           FROM pedido WHERE asesora_codigo = 'A-10587'`,
      );
      expect(agregado).toMatchObject({ pedidos: 412, total: '18640000', ayudas: '410000' });
      expect(agregado?.min).toBeGreaterThanOrEqual(4);
      expect(agregado?.max).toBeLessThanOrEqual(8);
    });

    it('resumen esperado de A-10233', async () => {
      const res = await resumen('A-10233').expect(200);
      expect(res.body).toEqual({
        codigo: 'A-10233',
        nombre: 'Luz Marina Ospina Gil',
        zona: 'Z-112',
        cedula: 'XXXX1245',
        cuentaPago: 'XXXX7710',
        pedidos: 1,
        valorEscala: 270_000,
        porcentajeGanancia: 20,
        gananciaEstimada: 54_000,
        cupoDisponible: 630_000,
      });
    });

    it('resumen esperado de A-10587 (412 pedidos, ayudas fuera de la escala, cupo con ayudas)', async () => {
      const res = await resumen('A-10587').expect(200);
      expect(res.body).toEqual({
        codigo: 'A-10587',
        nombre: 'Yuliana Restrepo Mesa',
        zona: 'Z-112',
        cedula: 'XXXX4821',
        cuentaPago: 'XXXX9045',
        pedidos: 412,
        valorEscala: 18_230_000,
        porcentajeGanancia: 35,
        gananciaEstimada: 6_380_500,
        cupoDisponible: 5_110_000,
      });
    });

    it('el seed es repetible: dos ejecuciones dejan el mismo estado y la secuencia continúa en 414', async () => {
      await sembrar(db);
      const res = await registrar(pedido('A-10233', linea('P-3301'), linea('P-3517'))).expect(201);
      expect(cuerpoDe(res).numeroPedido).toBe('C14-000414');
      expect(await contarPedidos('A-10587')).toBe(412);
    });
  });

  describe('resumen por un servidor HTTP real, con valores derivados del enunciado', () => {
    let servidor: NestExpressApplication;
    let base: string;

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
      servidor = moduleRef.createNestApplication<NestExpressApplication>();
      configureApp(servidor);
      await servidor.listen(0, '127.0.0.1');
      base = `http://127.0.0.1:${(servidor.getHttpServer().address() as { port: number }).port}`;
    });
    afterAll(async () => {
      await servidor.close();
    });

    const consultar = async (codigo: string) => {
      const respuesta = await fetch(`${base}${rutaResumen(codigo)}`, {
        headers: { Authorization: bearer('Z-112') },
      });
      return {
        estado: respuesta.status,
        cuerpo: (await respuesta.json()) as Record<string, unknown>,
      };
    };

    it('A-10233: 1 pedido de 270.000 (solo productos) -> 20 %, ganancia 54.000, cupo 630.000', async () => {
      const { estado, cuerpo } = await consultar('A-10233');
      const valorEscala = 270_000; // solo productos
      expect(estado).toBe(200);
      expect(cuerpo).toMatchObject({
        pedidos: 1,
        valorEscala,
        porcentajeGanancia: 20, // "Hasta 299.999"
        gananciaEstimada: (valorEscala * 20) / 100,
        cupoDisponible: 900_000 - 0 - 270_000, // cupo - saldo - pedidos de la campaña
      });
    });

    it('A-10587: 412 pedidos, 18.640.000 con 410.000 en ayudas -> escala 18.230.000, 35 %, ganancia 6.380.500, cupo 5.110.000', async () => {
      const total = 18_640_000;
      const ayudas = 410_000;
      const valorEscala = total - ayudas; // las ayudas no cuentan para la escala
      const { estado, cuerpo } = await consultar('A-10587');
      expect(estado).toBe(200);
      expect(cuerpo).toMatchObject({
        pedidos: 412,
        valorEscala,
        porcentajeGanancia: 35, // "Desde 1.500.000"
        gananciaEstimada: (valorEscala * 35) / 100,
        cupoDisponible: 25_000_000 - 1_250_000 - total, // las ayudas SÍ consumen cupo
      });
      expect(cuerpo).toMatchObject({ cedula: 'XXXX4821', cuentaPago: 'XXXX9045', zona: 'Z-112' });
    });
  });

  describe('autenticación y autorización', () => {
    it.each([
      ['sin encabezado', undefined],
      ['esquema incorrecto', 'Basic abc'],
      ['token mal formado', 'Bearer no.es.jwt'],
      [
        'firma de otra llave',
        `Bearer ${token('Z-112', {}, 'otra-llave-distinta-de-al-menos-32-caracteres')}`,
      ],
      ['vencido', `Bearer ${token('Z-112', { exp: ahora() - 10 })}`],
      ['sin exp', `Bearer ${token('Z-112', { exp: undefined })}`],
      ['zona con formato inválido', `Bearer ${token('Z-112', { zona: 'cualquiera' })}`],
    ])('401 con token %s', async (_nombre, encabezado) => {
      const peticion = http().get(rutaResumen('A-10233'));
      const res = await (
        encabezado === undefined ? peticion : peticion.set('Authorization', encabezado)
      ).expect(401);
      expect(res.body).toMatchObject({ codigo: 'NO_AUTENTICADO', campos: [] });
    });

    it('401 con algoritmo "none" (sin firma)', async () => {
      const b64 = (valor: object) => Buffer.from(JSON.stringify(valor)).toString('base64url');
      const sinFirma = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'x', rol: 'lider', zona: 'Z-112', exp: ahora() + 600 })}.`;
      await http()
        .get(rutaResumen('A-10233'))
        .set('Authorization', `Bearer ${sinFirma}`)
        .expect(401);
    });

    it('403 si el rol no es lider', async () => {
      const res = await http()
        .get(rutaResumen('A-10233'))
        .set('Authorization', `Bearer ${token('Z-112', { rol: 'asesora' })}`)
        .expect(403);
      expect(cuerpoDe(res).codigo).toBe('ROL_NO_PERMITIDO');
    });

    it('403 al consultar o registrar para una asesora de otra zona; nada cambia', async () => {
      const consulta = await resumen('A-10233', 'Z-207').expect(403);
      expect(cuerpoDe(consulta).codigo).toBe('ZONA_NO_PERMITIDA');
      const registro = await registrar(
        pedido('A-10233', linea('P-3301'), linea('P-3517')),
        'Z-207',
      ).expect(403);
      expect(cuerpoDe(registro).codigo).toBe('ZONA_NO_PERMITIDA');
      expect(await contarPedidos('A-10233')).toBe(1);
    });

    it('las respuestas personalizadas llevan Cache-Control: no-store (éxito y error)', async () => {
      const ok = await resumen('A-10233').expect(200);
      expect(ok.headers['cache-control']).toBe('no-store');
      const error = await resumen('A-10233', 'Z-207').expect(403);
      expect(error.headers['cache-control']).toBe('no-store');
    });
  });

  describe('formato (400), existencia (404)', () => {
    it('devuelve el detalle por campo con rutas lineas[i].campo', async () => {
      const res = await registrar({
        codigoAsesora: 'X-1',
        lineas: [
          { codigoProducto: 'P-3301', cantidad: 2 },
          { codigoProducto: 'P-3315', cantidad: 25 },
          { codigoProducto: 'ZZ-1', cantidad: 1.5 },
        ],
      }).expect(400);
      expect(cuerpoDe(res).codigo).toBe('FORMATO_INVALIDO');
      const campos = (cuerpoDe(res).campos as { campo: string }[]).map((c) => c.campo);
      expect(campos).toEqual(
        expect.arrayContaining([
          'codigoAsesora',
          'lineas[1].cantidad',
          'lineas[2].codigoProducto',
          'lineas[2].cantidad',
        ]),
      );
    });

    it('rechaza 0 líneas, más de 20 líneas y cantidades 0', async () => {
      const cero = await registrar({ codigoAsesora: 'A-10233', lineas: [] }).expect(400);
      expect(cuerpoDe(cero).campos?.[0]?.campo).toBe('lineas');
      const muchas = Array.from({ length: 21 }, (_, i) => linea(`P-${3000 + i}`));
      const exceso = await registrar({ codigoAsesora: 'A-10233', lineas: muchas }).expect(400);
      expect(cuerpoDe(exceso).campos?.[0]?.campo).toBe('lineas');
      const cantidad = await registrar(
        pedido('A-10233', { codigoProducto: 'P-3301', cantidad: 0 }),
      ).expect(400);
      expect(cuerpoDe(cantidad).campos?.[0]?.campo).toBe('lineas[0].cantidad');
    });

    it('rechaza productos repetidos indicando la línea repetida', async () => {
      const res = await registrar(
        pedido('A-10233', linea('P-3301'), linea('P-3315'), linea('P-3301', 2)),
      ).expect(400);
      expect(cuerpoDe(res).campos).toEqual([
        { campo: 'lineas[2].codigoProducto', mensaje: expect.any(String) as string },
      ]);
    });

    it('rechaza propiedades desconocidas y parámetros de ruta inválidos', async () => {
      await registrar({ ...pedido('A-10233', linea('P-3301')), zona: 'Z-207' }).expect(400);
      const ruta = await http()
        .get('/api/v1/campanas/14-2026/asesoras/A-1/resumen')
        .set('Authorization', bearer())
        .expect(400);
      expect(cuerpoDe(ruta).campos?.map((c) => c.campo)).toEqual(
        expect.arrayContaining(['campana', 'codigo']),
      );
    });

    it('404 para asesora, producto y campaña inexistentes', async () => {
      const asesora = await registrar(pedido('A-99999', linea('P-3301'), linea('P-3517'))).expect(
        404,
      );
      expect(cuerpoDe(asesora).codigo).toBe('ASESORA_NO_ENCONTRADA');
      const producto = await registrar(pedido('A-10233', linea('P-3301'), linea('P-9999'))).expect(
        404,
      );
      expect(producto.body).toMatchObject({
        codigo: 'PRODUCTO_NO_ENCONTRADO',
        campos: [{ campo: 'lineas[1].codigoProducto' }],
      });
      await resumen('A-99999').expect(404);
      await http()
        .get('/api/v1/campanas/C99-2026/asesoras/A-10233/resumen')
        .set('Authorization', bearer())
        .expect(404);
      expect(await contarPedidos('A-10233')).toBe(1);
    });
  });

  describe('reglas de negocio', () => {
    it('registra con la respuesta del contrato y el resumen refleja el pedido (ayudas fuera de la escala)', async () => {
      const res = await registrar(
        pedido('A-10233', linea('P-3301', 2), linea('AV-901'), linea('P-3315')),
      ).expect(201);
      expect(res.body).toEqual({
        numeroPedido: 'C14-000414',
        valorCatalogo: 237_300,
        valorAyudasVenta: 25_000,
        estado: 'REGISTRADO',
      });
      const r = await resumen('A-10233').expect(200);
      expect(r.body).toMatchObject({
        pedidos: 2,
        valorEscala: 270_000 + 179_800 + 32_500,
        porcentajeGanancia: 25,
        cupoDisponible: 900_000 - 270_000 - 237_300,
      });
    });

    it('aplica el nuevo porcentaje retroactivamente a todo el valor acumulado', async () => {
      await registrar(pedido('A-20977', linea('P-3301', 3)), 'Z-207').expect(201); // 269.700 -> 20 %
      expect(cuerpoDe(await resumen('A-20977', 'Z-207'))).toMatchObject({
        valorEscala: 269_700,
        porcentajeGanancia: 20,
        gananciaEstimada: 53_940,
      });
      await registrar(pedido('A-20977', linea('P-3517')), 'Z-207').expect(201); // 394.600 -> 25 %
      expect(cuerpoDe(await resumen('A-20977', 'Z-207'))).toMatchObject({
        valorEscala: 394_600,
        porcentajeGanancia: 25,
        gananciaEstimada: 98_650,
      });
    });

    it('pedido mínimo: 99.900 en productos se rechaza (422) aunque las ayudas lo completen; 100.000 se acepta', async () => {
      const ayudas = await registrar(
        pedido('A-20977', linea('P-3420', 3), linea('AV-901', 10)),
        'Z-207',
      ).expect(422);
      expect(cuerpoDe(ayudas).codigo).toBe('PEDIDO_MINIMO_NO_ALCANZADO'); // 83.700 productos + 250.000 ayudas
      await registrar(pedido('A-20977', linea('P-3420', 1), linea('P-3315', 1)), 'Z-207').expect(
        422,
      ); // 60.400
      expect(await contarPedidos('A-20977')).toBe(0);
    });

    it('409 por cupo insuficiente sin dejar registros ni consumir cupo (la ayuda de venta consume cupo)', async () => {
      // A-11002: 400.000 - 180.000 = 220.000 disponibles.
      const antes = cuerpoDe(await resumen('A-11002')).cupoDisponible;
      expect(antes).toBe(220_000);
      const rechazado = await registrar(
        pedido('A-11002', linea('P-3517'), linea('AV-901', 4)),
      ).expect(409); // 124.900 + 100.000
      expect(cuerpoDe(rechazado).codigo).toBe('CUPO_INSUFICIENTE');
      expect(await contarPedidos('A-11002')).toBe(0);
      expect(cuerpoDe(await resumen('A-11002')).cupoDisponible).toBe(antes);
      // Justo el cupo disponible: 124.900 + 95.100 no existe; con 4 × 25.000 + 120.000 no, usamos P-3517 (124.900) + 3 AV-901 (75.000) = 199.900 <= 220.000.
      await registrar(pedido('A-11002', linea('P-3517'), linea('AV-901', 3))).expect(201);
      expect(cuerpoDe(await resumen('A-11002')).cupoDisponible).toBe(20_100);
    });

    it('A-10587 (412 pedidos) registra un pedido nuevo contra el cupo real', async () => {
      await registrar(pedido('A-10587', linea('P-3488', 2), linea('P-3301'))).expect(201);
      const r = await resumen('A-10587').expect(200);
      expect(r.body).toMatchObject({ pedidos: 413, cupoDisponible: 5_110_000 - 527_900 });
    });

    it('ninguna asesora sembrada expone cédula, celular ni cuenta completos, ni en éxito ni en errores', async () => {
      const sensibles = ASESORAS.flatMap((a) => [
        a.cedula,
        a.celular,
        a.cuentaPago,
        a.cuentaPago.split(' ').at(-1) ?? '',
      ]);
      for (const asesora of ASESORAS) {
        const res = await resumen(asesora.codigo, asesora.zona).expect(200);
        const cuerpoCrudo = res.text;
        for (const valor of sensibles) {
          expect(cuerpoCrudo).not.toContain(valor);
        }
        expect(cuerpoCrudo).not.toMatch(/celular|telefono|teléfono/i);
        expect(res.headers['cache-control']).toBe('no-store');
      }
      // Los errores tampoco reflejan datos personales.
      const rechazo = await resumen('A-20941', 'Z-112').expect(403);
      const error = await registrar(pedido('A-20941', linea('P-3301')), 'Z-112').expect(403);
      for (const texto of [rechazo.text, error.text]) {
        for (const valor of sensibles) {
          expect(texto).not.toContain(valor);
        }
      }
    });

    it('no expone datos personales ni campos de más', async () => {
      const res = await resumen('A-11002').expect(200);
      const texto = JSON.stringify(res.body);
      expect(texto).not.toMatch(/3152290034|32558190|celular/);
      expect(Object.keys(res.body as object).sort()).toEqual(
        [
          'codigo',
          'nombre',
          'zona',
          'cedula',
          'cuentaPago',
          'pedidos',
          'valorEscala',
          'porcentajeGanancia',
          'gananciaEstimada',
          'cupoDisponible',
        ].sort(),
      );
      expect(cuerpoDe(res).cedula).toBe('XXXX8190');
      expect(cuerpoDe(res).cuentaPago).toBe('XXXX0034');
    });
  });

  describe('idempotencia', () => {
    const cuerpo = () => pedido('A-20977', linea('P-3301', 2), linea('P-3517'));

    it('repetir la misma clave y solicitud devuelve el 201 original sin crear otro pedido ni consumir cupo', async () => {
      const primero = await registrar(cuerpo(), 'Z-207', 'clave-1').expect(201);
      const cupo = cuerpoDe(await resumen('A-20977', 'Z-207')).cupoDisponible;
      const segundo = await registrar(cuerpo(), 'Z-207', 'clave-1').expect(201);
      expect(segundo.body).toEqual(primero.body);
      expect(await contarPedidos('A-20977')).toBe(1);
      expect(cuerpoDe(await resumen('A-20977', 'Z-207')).cupoDisponible).toBe(cupo);
    });

    it('respuesta perdida: el servidor ya confirmó, el reintento con la clave y carga originales no duplica y el cupo se consume una sola vez', async () => {
      const antes = cuerpoDe(await resumen('A-20977', 'Z-207')).cupoDisponible ?? 0;
      // El cliente nunca recibió esta respuesta (se descarta); el pedido ya está confirmado.
      await registrar(cuerpo(), 'Z-207', 'respuesta-perdida').expect(201);
      const reintento = await registrar(cuerpo(), 'Z-207', 'respuesta-perdida').expect(201);
      expect(await contarPedidos('A-20977')).toBe(1);
      // 2 x P-3301 (89.900) + 1 x P-3517 (124.900) = 304.700 a precio de catálogo, descontados una vez.
      expect(antes - (cuerpoDe(await resumen('A-20977', 'Z-207')).cupoDisponible ?? 0)).toBe(
        304_700,
      );
      const [fila] = await db.query<{ n: number }[]>(
        'SELECT count(DISTINCT numero)::int AS n FROM pedido WHERE asesora_codigo = $1',
        ['A-20977'],
      );
      expect(fila?.n).toBe(1);
      expect(cuerpoDe(reintento).numeroPedido).toMatch(/^C14-\d{6}$/);
    });

    it('dos pedidos intencionales idénticos con claves distintas son válidos: dos pedidos, dos consumos de cupo', async () => {
      const antes = cuerpoDe(await resumen('A-20977', 'Z-207')).cupoDisponible ?? 0;
      const a = await registrar(cuerpo(), 'Z-207', 'intencion-a').expect(201);
      const b = await registrar(cuerpo(), 'Z-207', 'intencion-b').expect(201);
      expect(cuerpoDe(a).numeroPedido).not.toBe(cuerpoDe(b).numeroPedido);
      expect(await contarPedidos('A-20977')).toBe(2);
      expect(antes - (cuerpoDe(await resumen('A-20977', 'Z-207')).cupoDisponible ?? 0)).toBe(
        609_400,
      );
    });

    it('una solicitud equivalente (líneas en otro orden) es la misma solicitud', async () => {
      const primero = await registrar(
        pedido('A-20977', linea('P-3301', 2), linea('P-3517')),
        'Z-207',
        'orden',
      ).expect(201);
      const segundo = await registrar(
        pedido('A-20977', linea('P-3517'), linea('P-3301', 2)),
        'Z-207',
        'orden',
      ).expect(201);
      expect(segundo.body).toEqual(primero.body);
    });

    it('la repetición sigue devolviendo 201 aunque el cupo se agote después (se evalúa antes que cupo y mínimo)', async () => {
      const primero = await registrar(
        pedido('A-11002', linea('P-3517'), linea('AV-901', 3)),
        'Z-112',
        'agotar',
      ).expect(201);
      // Cupo restante 20.100: un pedido nuevo igual ya no cabe, pero la repetición no se rechaza.
      await registrar(pedido('A-11002', linea('P-3517'), linea('AV-901', 3)), 'Z-112').expect(409);
      const repeticion = await registrar(
        pedido('A-11002', linea('P-3517'), linea('AV-901', 3)),
        'Z-112',
        'agotar',
      ).expect(201);
      expect(repeticion.body).toEqual(primero.body);
    });

    it('409 si la misma clave se usa con otra solicitud', async () => {
      await registrar(cuerpo(), 'Z-207', 'clave-2').expect(201);
      const conflicto = await registrar(
        pedido('A-20977', linea('P-3301', 3), linea('P-3517')),
        'Z-207',
        'clave-2',
      ).expect(409);
      expect(cuerpoDe(conflicto).codigo).toBe('CLAVE_IDEMPOTENCIA_REUTILIZADA');
      expect(await contarPedidos('A-20977')).toBe(1);
    });

    it('la repetición también exige zona: otra líder no puede reproducirla (403) y su clave es otro ámbito', async () => {
      await registrar(cuerpo(), 'Z-207', 'clave-3').expect(201);
      await registrar(cuerpo(), 'Z-112', 'clave-3').expect(403);
      expect(await contarPedidos('A-20977')).toBe(1);
    });

    it('sin encabezado no hay deduplicación: dos solicitudes iguales crean dos pedidos', async () => {
      await registrar(cuerpo(), 'Z-207').expect(201);
      await registrar(cuerpo(), 'Z-207').expect(201);
      expect(await contarPedidos('A-20977')).toBe(2);
    });

    it('rechaza una clave con formato inválido', async () => {
      const res = await registrar(cuerpo(), 'Z-207', 'clave con espacios').expect(400);
      expect(cuerpoDe(res).campos).toEqual([
        { campo: 'Idempotency-Key', mensaje: expect.any(String) as string },
      ]);
    });

    it('diez peticiones simultáneas con la misma clave crean un solo pedido', async () => {
      const respuestas = await Promise.all(
        Array.from({ length: 10 }, () => registrar(cuerpo(), 'Z-207', 'carrera')),
      );
      expect(respuestas.map((r) => r.status)).toEqual(Array(10).fill(201));
      expect(
        new Set(respuestas.map((r) => (r.body as { numeroPedido: string }).numeroPedido)).size,
      ).toBe(1);
      expect(await contarPedidos('A-20977')).toBe(1);
    });
  });

  describe('concurrencia y atomicidad', () => {
    it('pedidos simultáneos de la misma asesora nunca sobregiran el cupo', async () => {
      // A-11002 dispone de 220.000; cada pedido vale 124.900: solo cabe uno.
      const respuestas = await Promise.all(
        Array.from({ length: 12 }, () => registrar(pedido('A-11002', linea('P-3517')))),
      );
      const estados = respuestas.map((r) => r.status).sort();
      expect(estados.filter((e) => e === 201)).toHaveLength(1);
      expect(estados.filter((e) => e === 409)).toHaveLength(11);
      expect(await contarPedidos('A-11002')).toBe(1);
      expect(cuerpoDe(await resumen('A-11002')).cupoDisponible).toBe(220_000 - 124_900);
    });

    it('el cupo se reparte exacto entre pedidos simultáneos y los números son únicos', async () => {
      // A-20977: 5.000.000; pedidos de 1.249.000 (P-3517 x10): caben exactamente 4 de 12.
      const respuestas = await Promise.all(
        Array.from({ length: 12 }, () =>
          registrar(pedido('A-20977', linea('P-3517', 10)), 'Z-207'),
        ),
      );
      const creados = respuestas.filter((r) => r.status === 201);
      expect(creados).toHaveLength(4);
      expect(respuestas.filter((r) => r.status === 409)).toHaveLength(8);
      const numeros = new Set(
        creados.map((r) => (r.body as { numeroPedido: string }).numeroPedido),
      );
      expect(numeros.size).toBe(4);
      expect(cuerpoDe(await resumen('A-20977', 'Z-207')).cupoDisponible).toBe(
        5_000_000 - 4 * 1_249_000,
      );
    });

    it('un fallo a mitad de la transacción deshace todo y libera el bloqueo', async () => {
      const referencia = app.get(ReferenciaRepository);
      const espia = jest
        .spyOn(referencia, 'consumo')
        .mockRejectedValueOnce(new Error('fallo simulado'));
      try {
        const fallido = await registrar(pedido('A-20977', linea('P-3517', 10)), 'Z-207').expect(
          500,
        );
        expect(cuerpoDe(fallido).codigo).toBe('ERROR_INTERNO');
        expect(JSON.stringify(fallido.body)).not.toContain('fallo simulado');
      } finally {
        espia.mockRestore();
      }
      expect(await contarPedidos('A-20977')).toBe(0);
      await registrar(pedido('A-20977', linea('P-3517', 10)), 'Z-207').expect(201);
    });
  });
});
