import type { LineaPedido, TipoProducto, TramoEscala } from '../../pedidos/dominio/politicas';

/** Datos de la sección 4.1 del enunciado (tal cual se entregaron). */
export const CAMPANA = { codigo: 'C14-2026', pedidoMinimo: 100_000 } as const;

export const PRODUCTOS: readonly {
  codigo: string;
  descripcion: string;
  tipo: TipoProducto;
  precioCatalogo: number;
}[] = [
  {
    codigo: 'P-3301',
    descripcion: 'Fragancia Brisa 50 ml',
    tipo: 'producto',
    precioCatalogo: 89_900,
  },
  {
    codigo: 'P-3315',
    descripcion: 'Crema corporal avena 400 ml',
    tipo: 'producto',
    precioCatalogo: 32_500,
  },
  {
    codigo: 'P-3420',
    descripcion: 'Labial mate larga duración',
    tipo: 'producto',
    precioCatalogo: 27_900,
  },
  {
    codigo: 'P-3488',
    descripcion: 'Set ollas antiadherentes x3',
    tipo: 'producto',
    precioCatalogo: 219_000,
  },
  {
    codigo: 'P-3502',
    descripcion: 'Base líquida tono medio',
    tipo: 'producto',
    precioCatalogo: 45_900,
  },
  {
    codigo: 'P-3517',
    descripcion: 'Kit cuidado facial',
    tipo: 'producto',
    precioCatalogo: 124_900,
  },
  {
    codigo: 'AV-901',
    descripcion: 'Catálogos C14 paquete x10',
    tipo: 'ayuda_venta',
    precioCatalogo: 25_000,
  },
  {
    codigo: 'AV-915',
    descripcion: 'Bolsas de entrega paquete x50',
    tipo: 'ayuda_venta',
    precioCatalogo: 18_000,
  },
];

export const ESCALA: readonly TramoEscala[] = [
  { desdeValor: 0, porcentaje: 20 },
  { desdeValor: 300_000, porcentaje: 25 },
  { desdeValor: 800_000, porcentaje: 30 },
  { desdeValor: 1_500_000, porcentaje: 35 },
];

export const ASESORAS = [
  {
    codigo: 'A-10233',
    nombre: 'Luz Marina Ospina Gil',
    cedula: '43871245',
    celular: '3104528871',
    cuentaPago: 'Bancolombia ahorros 61200457710',
    zona: 'Z-112',
    tipo: 'asesora',
    cupoCredito: 900_000,
    saldoPendiente: 0,
  },
  {
    codigo: 'A-10587',
    nombre: 'Yuliana Restrepo Mesa',
    cedula: '1036654821',
    celular: '3017764120',
    cuentaPago: 'Davivienda ahorros 488102339045',
    zona: 'Z-112',
    tipo: 'empresaria',
    cupoCredito: 25_000_000,
    saldoPendiente: 1_250_000,
  },
  {
    codigo: 'A-11002',
    nombre: 'Diana Patricia Cano',
    cedula: '32558190',
    celular: '3152290034',
    cuentaPago: 'Nequi 3152290034',
    zona: 'Z-112',
    tipo: 'asesora',
    cupoCredito: 400_000,
    saldoPendiente: 180_000,
  },
  {
    codigo: 'A-20941',
    nombre: 'Sandra Milena Ríos',
    cedula: '1017223390',
    celular: '3006617745',
    cuentaPago: 'Bancolombia ahorros 61288830125',
    zona: 'Z-207',
    tipo: 'asesora',
    cupoCredito: 700_000,
    saldoPendiente: 0,
  },
  {
    codigo: 'A-20977',
    nombre: 'Martha Lucía Vélez',
    cedula: '42998761',
    celular: '3128840092',
    cuentaPago: 'BBVA ahorros 0013055871',
    zona: 'Z-207',
    tipo: 'empresaria',
    cupoCredito: 5_000_000,
    saldoPendiente: 0,
  },
] as const;

export interface PedidoHistorico {
  asesoraCodigo: string;
  lineas: LineaPedido[];
  valorProductos: number;
  valorAyudasVenta: number;
}

const precioDe = (codigo: string): number =>
  PRODUCTOS.find((producto) => producto.codigo === codigo)?.precioCatalogo ?? 0;

/** A-10233: un pedido de 270.000 solo en productos, a precios de catálogo. */
export function pedidoHistoricoA10233(): PedidoHistorico {
  const lineas: LineaPedido[] = [
    ['P-3301', 1],
    ['P-3315', 1],
    ['P-3420', 2],
    ['P-3502', 2],
  ].map(([codigoProducto, cantidad]) => ({
    codigoProducto: codigoProducto as string,
    tipo: 'producto' as const,
    precioUnitario: precioDe(codigoProducto as string),
    cantidad: cantidad as number,
  }));
  return { asesoraCodigo: 'A-10233', lineas, valorProductos: 270_000, valorAyudasVenta: 0 };
}

const CODIGOS_PRODUCTO = PRODUCTOS.filter((p) => p.tipo === 'producto').map((p) => p.codigo);

/**
 * A-10587: exactamente 412 pedidos de 4 a 6 líneas que suman 18.640.000, de los cuales 410.000
 * son ayudas de venta (2 × AV-901 + 20 × AV-915 en los primeros 22 pedidos). Determinista: sin
 * azar ni reloj. Son FIXTURES históricos importados: sus precios unitarios son instantáneas
 * sintéticas que cuadran los totales del enunciado (con precios de catálogo y 4 líneas distintas
 * cada pedido costaría más de 100.000, imposible con un promedio de ~45.000).
 */
export function pedidosHistoricosA10587(): PedidoHistorico[] {
  return Array.from({ length: 412 }, (_, i) => {
    const total = 45_200 + (i < 176 ? 100 : 0);
    const lineasTotales = 4 + (i % 3);
    const ayuda = i < 2 ? 'AV-901' : i < 22 ? 'AV-915' : undefined;
    const valorAyudasVenta = ayuda === undefined ? 0 : precioDe(ayuda);
    const valorProductos = total - valorAyudasVenta;

    const lineasProducto = lineasTotales - (ayuda === undefined ? 0 : 1);
    const centenas = valorProductos / 100;
    const base = Math.floor(centenas / lineasProducto);
    const resto = centenas % lineasProducto;
    const lineas: LineaPedido[] = Array.from({ length: lineasProducto }, (_, j) => ({
      codigoProducto: CODIGOS_PRODUCTO[(i + j) % CODIGOS_PRODUCTO.length] as string,
      tipo: 'producto' as const,
      precioUnitario: (base + (j < resto ? 1 : 0)) * 100,
      cantidad: 1,
    }));
    if (ayuda !== undefined) {
      lineas.push({
        codigoProducto: ayuda,
        tipo: 'ayuda_venta',
        precioUnitario: valorAyudasVenta,
        cantidad: 1,
      });
    }
    return { asesoraCodigo: 'A-10587', lineas, valorProductos, valorAyudasVenta };
  });
}
