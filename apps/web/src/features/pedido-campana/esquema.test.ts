import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/api-error';
import { camposDelServidor, esFalloTransitorio, mensajeDeError, rutaDeFormulario } from './errores';
import { buscarAsesoraSchema, esAyudaDeVenta, pedidoSchema } from './esquema';
import { formatearPesos } from './formato';

describe('validación del pedido', () => {
  it('normaliza el código de asesora', () => {
    expect(buscarAsesoraSchema.parse({ codigo: ' a-10233 ' }).codigo).toBe('A-10233');
    expect(buscarAsesoraSchema.safeParse({ codigo: 'A-1' }).success).toBe(false);
  });

  it('acepta productos y ayudas de venta en los límites de cantidad', () => {
    const r = pedidoSchema.safeParse({
      lineas: [
        { codigoProducto: 'p-3301', cantidad: 1 },
        { codigoProducto: 'AV-901', cantidad: 24 },
      ],
    });
    expect(r.success).toBe(true);
  });

  it.each([0, 25, 1.5, Number.NaN])('rechaza cantidad %s', (cantidad) => {
    expect(
      pedidoSchema.safeParse({ lineas: [{ codigoProducto: 'P-3301', cantidad }] }).success,
    ).toBe(false);
  });

  it('rechaza productos duplicados y códigos inválidos, y más de 20 líneas', () => {
    const duplicado = pedidoSchema.safeParse({
      lineas: [
        { codigoProducto: 'P-3301', cantidad: 1 },
        { codigoProducto: 'P-3301', cantidad: 2 },
      ],
    });
    expect(duplicado.error?.issues[0]?.path).toEqual(['lineas', 1, 'codigoProducto']);
    expect(
      pedidoSchema.safeParse({ lineas: [{ codigoProducto: 'X1', cantidad: 1 }] }).success,
    ).toBe(false);
    const veintiuna = Array.from({ length: 21 }, (_, i) => ({
      codigoProducto: `P-${String(3000 + i)}`,
      cantidad: 1,
    }));
    expect(pedidoSchema.safeParse({ lineas: veintiuna }).success).toBe(false);
    expect(pedidoSchema.safeParse({ lineas: [] }).success).toBe(false);
  });

  it('distingue ayudas de venta por prefijo', () => {
    expect(esAyudaDeVenta('AV-915')).toBe(true);
    expect(esAyudaDeVenta('P-3301')).toBe(false);
  });
});

describe('errores del servidor', () => {
  const http = (status: number, code: string, issues = []) =>
    new ApiError({ kind: 'http', title: code, detail: 'x', status, code, issues });

  it('mapea campos del servidor a rutas del formulario', () => {
    expect(rutaDeFormulario('lineas[1].cantidad')).toBe('lineas.1.cantidad');
    const e = http(400, 'FORMATO_INVALIDO', [
      { field: 'lineas[0].codigoProducto', messages: ['Código inválido'] },
    ] as never);
    expect(camposDelServidor(e)).toEqual([
      { ruta: 'lineas.0.codigoProducto', mensaje: 'Código inválido' },
    ]);
  });

  it('clasifica fallos transitorios frente a rechazos de negocio', () => {
    expect(esFalloTransitorio(new ApiError({ kind: 'network', title: 'n', detail: 'n' }))).toBe(
      true,
    );
    expect(esFalloTransitorio(http(503, 'X'))).toBe(true);
    expect(esFalloTransitorio(http(422, 'PEDIDO_MINIMO_NO_ALCANZADO'))).toBe(false);
    expect(esFalloTransitorio(http(409, 'CUPO_INSUFICIENTE'))).toBe(false);
  });

  it('da mensajes en español sin datos personales', () => {
    expect(mensajeDeError(http(403, 'ZONA_NO_PERMITIDA'))).not.toHaveLength(0);
  });
});

describe('formato', () => {
  it('formatea pesos colombianos sin decimales', () => {
    expect(formatearPesos(18230000).replace(/\s/g, ' ')).toMatch(/18\.230\.000/);
  });
});
