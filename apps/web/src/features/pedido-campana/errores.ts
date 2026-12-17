import { type ApiError, isApiError } from '@/shared/api/api-error';

const ESTADOS_TRANSITORIOS = new Set([408, 429, 500, 502, 503, 504]);

/**
 * El resultado del envío es incierto: puede que el servidor haya registrado el pedido aunque la
 * respuesta no llegara. Es seguro reintentar SOLO con la misma Idempotency-Key.
 */
export function esFalloTransitorio(error: unknown): boolean {
  if (!isApiError(error)) {
    return false;
  }
  if (error.kind === 'network' || error.kind === 'timeout' || error.kind === 'invalid-response') {
    return true;
  }
  return error.status !== undefined && ESTADOS_TRANSITORIOS.has(error.status);
}

export const esErrorDeSesion = (error: unknown): boolean =>
  isApiError(error) && error.status === 401;

/** Mensajes en español para el usuario; nunca incluyen datos personales ni detalles internos. */
export function mensajeDeError(error: unknown): string {
  if (!isApiError(error)) {
    return 'Ocurrió un error inesperado. Intenta de nuevo.';
  }
  if (error.kind === 'network' || error.kind === 'timeout') {
    return 'No se pudo comunicar con el servidor. Revisa la conexión e intenta de nuevo.';
  }
  switch (error.status) {
    case 401:
      return 'La sesión expiró o el token no es válido. Inicia sesión de nuevo.';
    case 403:
      return error.code === 'ROL_NO_PERMITIDO'
        ? 'Tu rol no permite operar pedidos.'
        : 'La asesora pertenece a otra zona: no puedes consultarla ni registrarle pedidos.';
    case 404:
      return error.code === 'PRODUCTO_NO_ENCONTRADO'
        ? 'Hay productos que no existen en la lista de precios de la campaña. Corrige las líneas marcadas.'
        : error.code === 'CAMPANA_NO_ENCONTRADA'
          ? 'La campaña no existe.'
          : 'No existe una asesora con ese código.';
    case 400:
      return 'Revisa los campos marcados: hay datos con formato inválido.';
    case 409:
    case 422:
      return error.message; // mensaje de negocio del servidor (cupo, pedido mínimo): sin datos personales
    default:
      return 'El servidor no pudo completar la solicitud. Intenta de nuevo.';
  }
}

/** `lineas[1].cantidad` (servidor) -> `lineas.1.cantidad` (React Hook Form). */
export const rutaDeFormulario = (campo: string): string => campo.replace(/\[(\d+)\]/g, '.$1');

export function camposDelServidor(error: ApiError): { ruta: string; mensaje: string }[] {
  return error.issues
    .filter((issue) => issue.field.startsWith('lineas'))
    .map((issue) => ({ ruta: rutaDeFormulario(issue.field), mensaje: issue.messages.join(' ') }));
}
