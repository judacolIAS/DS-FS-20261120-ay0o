import { createContext, useContext } from 'react';

export const RAIZ_CONSULTAS = 'pedido-campana';

export interface SesionContexto {
  /** El token vive solo en memoria de React: ni localStorage, ni sessionStorage, ni cookies. */
  token: string | null;
  /** Cambia en cada inicio/cierre de sesión; forma parte de las claves de consulta. */
  epoca: number;
  /** Se aborta al cerrar sesión: cancela peticiones en vuelo para que no restauren datos. */
  senal: () => AbortSignal;
  motivoCierre: string | undefined;
  iniciarSesion: (token: string) => void;
  cerrarSesion: (motivo?: string) => void;
}

export const Contexto = createContext<SesionContexto | null>(null);

export function useSesion(): SesionContexto {
  const valor = useContext(Contexto);
  if (valor === null) {
    throw new Error('useSesion debe usarse dentro de <SesionProvider>.');
  }
  return valor;
}
