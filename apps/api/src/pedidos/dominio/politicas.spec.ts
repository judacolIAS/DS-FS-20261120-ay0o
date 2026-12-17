import { ErrorNegocio } from './errores';
import {
  calcularCupoDisponible,
  calcularGanancia,
  enmascararUltimosCuatro,
  huellaSolicitud,
  indicesProductosRepetidos,
  porcentajeParaValor,
  type ProductoCatalogo,
  type TramoEscala,
  validarCupo,
  validarPedidoMinimo,
  valorizarLineas,
} from './politicas';

const ESCALA: TramoEscala[] = [
  { desdeValor: 0, porcentaje: 20 },
  { desdeValor: 300_000, porcentaje: 25 },
  { desdeValor: 800_000, porcentaje: 30 },
  { desdeValor: 1_500_000, porcentaje: 35 },
];
const CATALOGO = new Map<string, ProductoCatalogo>(
  [
    { codigo: 'P-3301', tipo: 'producto', precioCatalogo: 89_900 },
    { codigo: 'AV-901', tipo: 'ayuda_venta', precioCatalogo: 25_000 },
  ].map((producto) => [producto.codigo, producto as ProductoCatalogo]),
);

function codigoDeError(accion: () => void): string | undefined {
  try {
    accion();
  } catch (error) {
    return error instanceof ErrorNegocio ? error.codigo : 'otro';
  }
  return undefined;
}

describe('escala de ganancia', () => {
  it.each([
    [0, 20],
    [299_999, 20],
    [300_000, 25],
    [799_999, 25],
    [800_000, 30],
    [1_499_999, 30],
    [1_500_000, 35],
    [18_230_000, 35],
  ])('valor %i -> %i %%', (valor, esperado) => {
    expect(porcentajeParaValor(valor, ESCALA)).toBe(esperado);
  });

  it('aplica el nuevo porcentaje retroactivamente a todo el valor acumulado', () => {
    const antes = calcularGanancia(290_000, porcentajeParaValor(290_000, ESCALA));
    const despues = calcularGanancia(310_000, porcentajeParaValor(310_000, ESCALA));
    expect(antes).toBe(58_000); // 20 %
    expect(despues).toBe(77_500); // 25 % sobre los 310.000 completos, no solo sobre los 20.000 nuevos
  });
});

describe('calcularGanancia (redondeo mitad hacia arriba, enteros)', () => {
  it.each([
    [270_000, 20, 54_000],
    [18_230_000, 35, 6_380_500],
    [100_001, 20, 20_000], // 20000,2 -> 20000
    [100_003, 25, 25_001], // 25000,75 -> 25001
    [100_002, 25, 25_001], // 25000,5 -> 25001 (mitad hacia arriba)
    [0, 20, 0],
  ])('%i al %i %% = %i', (valor, porcentaje, esperado) => {
    expect(calcularGanancia(valor, porcentaje)).toBe(esperado);
  });
});

describe('valorizarLineas', () => {
  it('separa productos de ayudas de venta y congela el precio', () => {
    const valor = valorizarLineas(
      [
        { codigoProducto: 'P-3301', cantidad: 2 },
        { codigoProducto: 'AV-901', cantidad: 1 },
      ],
      CATALOGO,
    );
    expect(valor).toMatchObject({
      valorProductos: 179_800,
      valorAyudasVenta: 25_000,
      valorCatalogo: 204_800,
    });
    expect(valor.lineas[1]).toEqual({
      codigoProducto: 'AV-901',
      tipo: 'ayuda_venta',
      precioUnitario: 25_000,
      cantidad: 1,
    });
  });

  it('informa cada producto inexistente con su campo', () => {
    try {
      valorizarLineas(
        [
          { codigoProducto: 'P-3301', cantidad: 1 },
          { codigoProducto: 'P-9999', cantidad: 1 },
        ],
        CATALOGO,
      );
      fail('debía lanzar');
    } catch (error) {
      expect(error).toMatchObject({
        codigo: 'PRODUCTO_NO_ENCONTRADO',
        campos: [{ campo: 'lineas[1].codigoProducto' }],
      });
    }
  });
});

describe('pedido mínimo', () => {
  it('acepta exactamente el mínimo y rechaza un peso menos', () => {
    expect(codigoDeError(() => validarPedidoMinimo(100_000, 100_000))).toBeUndefined();
    expect(codigoDeError(() => validarPedidoMinimo(99_999, 100_000))).toBe(
      'PEDIDO_MINIMO_NO_ALCANZADO',
    );
  });

  it('un pedido solo de ayudas de venta no alcanza el mínimo', () => {
    const valor = valorizarLineas([{ codigoProducto: 'AV-901', cantidad: 24 }], CATALOGO);
    expect(valor.valorCatalogo).toBe(600_000);
    expect(codigoDeError(() => validarPedidoMinimo(valor.valorProductos, 100_000))).toBe(
      'PEDIDO_MINIMO_NO_ALCANZADO',
    );
  });
});

describe('cupo', () => {
  it('descuenta saldo pendiente y pedidos de la campaña (con ayudas de venta)', () => {
    expect(
      calcularCupoDisponible({
        cupoCredito: 900_000,
        saldoPendiente: 0,
        valorConsumidoCampana: 270_000,
      }),
    ).toBe(630_000);
    expect(
      calcularCupoDisponible({
        cupoCredito: 25_000_000,
        saldoPendiente: 1_250_000,
        valorConsumidoCampana: 18_640_000,
      }),
    ).toBe(5_110_000);
  });

  it('acepta un pedido igual al cupo disponible y rechaza un peso más', () => {
    expect(codigoDeError(() => validarCupo(630_000, 630_000))).toBeUndefined();
    expect(codigoDeError(() => validarCupo(630_001, 630_000))).toBe('CUPO_INSUFICIENTE');
  });
});

describe('productos repetidos y huella', () => {
  it('detecta repetidos por índice', () => {
    expect(
      indicesProductosRepetidos([
        { codigoProducto: 'P-3301', cantidad: 1 },
        { codigoProducto: 'AV-901', cantidad: 1 },
        { codigoProducto: 'P-3301', cantidad: 2 },
      ]),
    ).toEqual([2]);
  });

  it('la huella no depende del orden de las líneas pero sí de asesora, producto y cantidad', () => {
    const a = { codigoProducto: 'P-3301', cantidad: 1 };
    const b = { codigoProducto: 'AV-901', cantidad: 2 };
    expect(huellaSolicitud('A-10233', [a, b])).toBe(huellaSolicitud('A-10233', [b, a]));
    expect(huellaSolicitud('A-10233', [a, b])).not.toBe(huellaSolicitud('A-11002', [a, b]));
    expect(huellaSolicitud('A-10233', [a, b])).not.toBe(
      huellaSolicitud('A-10233', [a, { ...b, cantidad: 3 }]),
    );
  });
});

describe('enmascararUltimosCuatro', () => {
  it.each([
    ['43871245', 'XXXX1245'],
    ['Bancolombia ahorros 61200457710', 'XXXX7710'],
    ['Nequi 3152290034', 'XXXX0034'],
    ['123', 'XXXX123'],
    ['sin dígitos', 'XXXX'],
  ])('%s -> %s', (entrada, esperado) => {
    expect(enmascararUltimosCuatro(entrada)).toBe(esperado);
  });
});
