import { z } from 'zod';
import { apiGet, apiRequest } from '@/shared/api/client';

/** Única campaña con datos de referencia en el backend (ver DECISIONES.md, S-5). */
export const CAMPANA_ACTUAL = 'C14-2026';

const entero = z.number().int();

export const resumenSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  zona: z.string(),
  cedula: z.string(),
  cuentaPago: z.string(),
  pedidos: entero,
  valorEscala: entero,
  porcentajeGanancia: entero,
  gananciaEstimada: entero,
  cupoDisponible: entero,
});
export type ResumenAsesora = z.infer<typeof resumenSchema>;

export const pedidoRegistradoSchema = z.object({
  numeroPedido: z.string(),
  valorCatalogo: entero,
  valorAyudasVenta: entero,
  estado: z.literal('REGISTRADO'),
});
export type PedidoRegistrado = z.infer<typeof pedidoRegistradoSchema>;

export interface SolicitudPedido {
  codigoAsesora: string;
  lineas: { codigoProducto: string; cantidad: number }[];
}

/** Una intención de envío: la clave y la solicitud no cambian hasta resolver el resultado. */
export interface IntencionEnvio {
  clave: string;
  solicitud: SolicitudPedido;
}

const autorizacion = (token: string) => ({ Authorization: `Bearer ${token}` });
const rutaCampana = `/v1/campanas/${CAMPANA_ACTUAL}`;

export function consultarResumen(
  token: string,
  codigo: string,
  signal: AbortSignal,
): Promise<ResumenAsesora> {
  return apiGet(`${rutaCampana}/asesoras/${encodeURIComponent(codigo)}/resumen`, resumenSchema, {
    signal,
    headers: autorizacion(token),
  });
}

export function registrarPedido(
  token: string,
  intencion: IntencionEnvio,
  signal: AbortSignal,
): Promise<PedidoRegistrado> {
  return apiRequest('POST', `${rutaCampana}/pedidos`, {
    schema: pedidoRegistradoSchema,
    body: intencion.solicitud,
    signal,
    timeoutMs: 15_000,
    headers: { ...autorizacion(token), 'Idempotency-Key': intencion.clave },
  });
}
