import { createHash } from 'node:crypto';
import { type CampoInvalido, ErrorNegocio } from './errores';

export type TipoProducto = 'producto' | 'ayuda_venta';

export interface LineaSolicitada {
  codigoProducto: string;
  cantidad: number;
}

export interface ProductoCatalogo {
  codigo: string;
  tipo: TipoProducto;
  precioCatalogo: number;
}

/** Línea inmutable del pedido: precio y tipo quedan congelados al registrar. */
export interface LineaPedido {
  codigoProducto: string;
  tipo: TipoProducto;
  precioUnitario: number;
  cantidad: number;
}

export interface TramoEscala {
  desdeValor: number;
  porcentaje: number;
}

export interface ValorPedido {
  lineas: LineaPedido[];
  valorProductos: number;
  valorAyudasVenta: number;
  /** Productos + ayudas de venta, a precio de catálogo (lo que consume cupo). */
  valorCatalogo: number;
}

/** Índices de las líneas cuyo producto ya apareció antes en la solicitud. */
export function indicesProductosRepetidos(lineas: readonly LineaSolicitada[]): number[] {
  const vistos = new Set<string>();
  const repetidos: number[] = [];
  lineas.forEach((linea, indice) => {
    if (vistos.has(linea.codigoProducto)) {
      repetidos.push(indice);
    }
    vistos.add(linea.codigoProducto);
  });
  return repetidos;
}

export function validarSinProductosRepetidos(lineas: readonly LineaSolicitada[]): void {
  const campos: CampoInvalido[] = indicesProductosRepetidos(lineas).map((indice) => ({
    campo: `lineas[${indice}].codigoProducto`,
    mensaje: 'El producto está repetido; agrupa la cantidad en una sola línea.',
  }));
  if (campos.length > 0) {
    throw new ErrorNegocio('FORMATO_INVALIDO', 'La solicitud tiene datos inválidos.', campos);
  }
}

/** Congela precio y tipo del catálogo y separa productos de ayudas de venta. */
export function valorizarLineas(
  lineas: readonly LineaSolicitada[],
  catalogo: ReadonlyMap<string, ProductoCatalogo>,
): ValorPedido {
  const faltantes: CampoInvalido[] = [];
  const snapshot: LineaPedido[] = [];
  lineas.forEach((linea, indice) => {
    const producto = catalogo.get(linea.codigoProducto);
    if (producto === undefined) {
      faltantes.push({
        campo: `lineas[${indice}].codigoProducto`,
        mensaje: 'El producto no existe en la lista de precios de la campaña.',
      });
      return;
    }
    snapshot.push({
      codigoProducto: producto.codigo,
      tipo: producto.tipo,
      precioUnitario: producto.precioCatalogo,
      cantidad: linea.cantidad,
    });
  });
  if (faltantes.length > 0) {
    throw new ErrorNegocio('PRODUCTO_NO_ENCONTRADO', 'Producto inexistente.', faltantes);
  }
  const subtotal = (tipo: TipoProducto): number =>
    snapshot
      .filter((linea) => linea.tipo === tipo)
      .reduce((suma, linea) => suma + linea.precioUnitario * linea.cantidad, 0);
  const valorProductos = subtotal('producto');
  const valorAyudasVenta = subtotal('ayuda_venta');
  return {
    lineas: snapshot,
    valorProductos,
    valorAyudasVenta,
    valorCatalogo: valorProductos + valorAyudasVenta,
  };
}

/** El mínimo se mide solo sobre productos (las ayudas de venta no cuentan). */
export function validarPedidoMinimo(valorProductos: number, pedidoMinimo: number): void {
  if (valorProductos < pedidoMinimo) {
    throw new ErrorNegocio(
      'PEDIDO_MINIMO_NO_ALCANZADO',
      `El pedido no alcanza el mínimo de ${pedidoMinimo} en productos a precio de catálogo.`,
    );
  }
}

/** Porcentaje del tramo más alto cuyo `desdeValor` no supera el valor de la campaña. */
export function porcentajeParaValor(valorEscala: number, escala: readonly TramoEscala[]): number {
  let porcentaje = 0;
  let mejorDesde = -1;
  for (const tramo of escala) {
    if (tramo.desdeValor <= valorEscala && tramo.desdeValor > mejorDesde) {
      mejorDesde = tramo.desdeValor;
      porcentaje = tramo.porcentaje;
    }
  }
  return porcentaje;
}

/**
 * Ganancia = valor × porcentaje / 100, redondeada al peso entero con "mitad hacia arriba"
 * (aritmética entera, determinista; valores y porcentajes son enteros no negativos).
 */
export function calcularGanancia(valorEscala: number, porcentaje: number): number {
  return Math.floor((valorEscala * porcentaje + 50) / 100);
}

export function calcularCupoDisponible(datos: {
  cupoCredito: number;
  saldoPendiente: number;
  valorConsumidoCampana: number;
}): number {
  return datos.cupoCredito - datos.saldoPendiente - datos.valorConsumidoCampana;
}

export function validarCupo(valorPedido: number, cupoDisponible: number): void {
  if (valorPedido > cupoDisponible) {
    throw new ErrorNegocio(
      'CUPO_INSUFICIENTE',
      `El pedido (${valorPedido}) supera el cupo disponible (${cupoDisponible}).`,
    );
  }
}

/**
 * Huella canónica de la solicitud para idempotencia: independiente del orden de las líneas.
 * Dos solicitudes "equivalentes" producen la misma huella.
 */
export function huellaSolicitud(codigoAsesora: string, lineas: readonly LineaSolicitada[]): string {
  const canonicas = [...lineas]
    .map(({ codigoProducto, cantidad }) => [codigoProducto, cantidad] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return createHash('sha256')
    .update(JSON.stringify({ codigoAsesora, lineas: canonicas }))
    .digest('hex');
}

/** Deja solo los cuatro últimos dígitos: "XXXX" + últimos 4 del último grupo numérico. */
export function enmascararUltimosCuatro(valor: string): string {
  const digitos = /(\d+)\D*$/.exec(valor)?.[1] ?? '';
  return `XXXX${digitos.slice(-4)}`;
}
