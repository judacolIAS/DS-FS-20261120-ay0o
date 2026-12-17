import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiError } from '@/shared/api/api-error';
import {
  registrarPedido,
  type IntencionEnvio,
  type PedidoRegistrado,
  type SolicitudPedido,
} from './api';
import { esErrorDeSesion, esFalloTransitorio } from './errores';

/** Reintentos automáticos acotados con espera creciente (≈ 60 s en total); luego, solo manual. */
export const RETRASOS_REINTENTO_MS = [2_000, 4_000, 8_000, 16_000, 30_000] as const;

export type EstadoEnvio =
  | { fase: 'inactivo' }
  | { fase: 'enviando'; intencion: IntencionEnvio }
  | { fase: 'incierto'; intencion: IntencionEnvio; automaticos: number; sinConexion: boolean }
  | { fase: 'registrado'; pedido: PedidoRegistrado }
  | { fase: 'rechazado'; error: ApiError };

interface Opciones {
  token: string;
  /** Señal de la sesión: se aborta al cerrar sesión. */
  senal: () => AbortSignal;
  epoca: number;
  alRegistrar: (pedido: PedidoRegistrado) => void;
  alExpirarSesion: () => void;
}

/**
 * Máquina de estados del envío de un pedido.
 *  - Una intención = una Idempotency-Key + una solicitud congelada, hasta conocer el resultado.
 *  - Un fallo de red/servidor deja el resultado INCIERTO (¿se registró?): se reintenta con la
 *    MISMA clave y la MISMA solicitud; jamás se genera una clave nueva para reintentar.
 *  - Un rechazo de negocio (4xx) resuelve la intención: no se reintenta.
 */
export function useEnvioPedido(opciones: Opciones) {
  const [estado, setEstado] = useState<EstadoEnvio>({ fase: 'inactivo' });
  const enCurso = useRef(false);
  const montado = useRef(true);
  const ultimas = useRef(opciones);
  useEffect(() => {
    ultimas.current = opciones;
  });

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  const ejecutar = useCallback(async (intencion: IntencionEnvio, automaticos: number) => {
    if (enCurso.current) {
      return; // evita el doble clic y reintentos solapados
    }
    enCurso.current = true;
    const { token, senal: obtenerSenal, epoca } = ultimas.current;
    const senal = obtenerSenal();
    const descartado = () => senal.aborted || !montado.current || ultimas.current.epoca !== epoca;
    setEstado({ fase: 'enviando', intencion });
    try {
      const pedido = await registrarPedido(token, intencion, senal);
      if (descartado()) {
        return;
      }
      setEstado({ fase: 'registrado', pedido });
      ultimas.current.alRegistrar(pedido);
    } catch (error) {
      if (descartado()) {
        return; // la sesión se cerró: el resultado no debe restaurar nada
      }
      if (esErrorDeSesion(error)) {
        ultimas.current.alExpirarSesion();
      } else if (esFalloTransitorio(error)) {
        setEstado({ fase: 'incierto', intencion, automaticos, sinConexion: !navigator.onLine });
      } else {
        setEstado({ fase: 'rechazado', error: error as ApiError });
      }
    } finally {
      enCurso.current = false;
    }
  }, []);

  const enviar = useCallback(
    (solicitud: SolicitudPedido) => {
      if (enCurso.current || estado.fase === 'incierto') {
        return;
      }
      void ejecutar({ clave: crypto.randomUUID(), solicitud }, 0);
    },
    [ejecutar, estado.fase],
  );

  const reintentar = useCallback(() => {
    if (estado.fase === 'incierto') {
      void ejecutar(estado.intencion, estado.automaticos);
    }
  }, [ejecutar, estado]);

  // Recuperación automática: con espera creciente y acotada mientras hay conexión, y de inmediato
  // al volver la conexión. Nunca un bucle de reintentos inmediatos.
  useEffect(() => {
    if (estado.fase !== 'incierto') {
      return;
    }
    const { intencion, automaticos } = estado;
    const alVolverLaConexion = () => void ejecutar(intencion, automaticos);
    window.addEventListener('online', alVolverLaConexion);
    const retraso = RETRASOS_REINTENTO_MS[automaticos];
    const temporizador =
      navigator.onLine && retraso !== undefined
        ? window.setTimeout(() => void ejecutar(intencion, automaticos + 1), retraso)
        : undefined;
    return () => {
      window.removeEventListener('online', alVolverLaConexion);
      window.clearTimeout(temporizador);
    };
  }, [estado, ejecutar]);

  return { estado, enviar, reintentar };
}
