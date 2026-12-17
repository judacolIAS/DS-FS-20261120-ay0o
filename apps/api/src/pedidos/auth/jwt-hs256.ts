import { createHmac, timingSafeEqual } from 'node:crypto';

export interface ClaimsLider {
  sub: string;
  rol: string;
  zona: string;
  exp: number;
}

const base64url = (data: Buffer | string): string => Buffer.from(data).toString('base64url');

function firma(secreto: string, contenido: string): Buffer {
  return createHmac('sha256', secreto).update(contenido).digest();
}

/** Firma un JWT HS256 (usado por el script de tokens de prueba y por las pruebas). */
export function firmarJwt(claims: Record<string, unknown>, secreto: string): string {
  const contenido = `${base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${base64url(JSON.stringify(claims))}`;
  return `${contenido}.${base64url(firma(secreto, contenido))}`;
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function decodificarJson(parte: string): unknown {
  return JSON.parse(Buffer.from(parte, 'base64url').toString('utf8'));
}

/**
 * Verifica firma HS256, algoritmo, vigencia y forma de los claims. Devuelve `null` ante cualquier
 * problema (no distingue el motivo hacia afuera). Nunca confía en claims sin firma válida.
 */
export function verificarJwt(
  token: string,
  secreto: string,
  ahoraSegundos = Math.floor(Date.now() / 1000),
): ClaimsLider | null {
  const partes = token.split('.');
  if (partes.length !== 3) {
    return null;
  }
  const [cabecera, carga, firmaRecibida] = partes as [string, string, string];
  try {
    const header = decodificarJson(cabecera);
    if (!esRegistro(header) || header.alg !== 'HS256') {
      return null; // rechaza "none" y cualquier otro algoritmo
    }
    const esperada = firma(secreto, `${cabecera}.${carga}`);
    const recibida = Buffer.from(firmaRecibida, 'base64url');
    if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) {
      return null;
    }
    const claims = decodificarJson(carga);
    if (
      !esRegistro(claims) ||
      typeof claims.sub !== 'string' ||
      claims.sub.length === 0 ||
      claims.sub.length > 64 ||
      typeof claims.rol !== 'string' ||
      typeof claims.zona !== 'string' ||
      !/^Z-\d{3}$/.test(claims.zona) ||
      typeof claims.exp !== 'number' ||
      claims.exp <= ahoraSegundos
    ) {
      return null;
    }
    if (typeof claims.nbf === 'number' && claims.nbf > ahoraSegundos) {
      return null;
    }
    return { sub: claims.sub, rol: claims.rol, zona: claims.zona, exp: claims.exp };
  } catch {
    return null;
  }
}
