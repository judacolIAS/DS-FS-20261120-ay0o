import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Contexto, RAIZ_CONSULTAS, type SesionContexto } from './sesion-contexto';

export function SesionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [epoca, setEpoca] = useState(0);
  const [motivoCierre, setMotivoCierre] = useState<string>();
  const controlador = useRef(new AbortController());

  const iniciarSesion = useCallback((nuevo: string) => {
    setMotivoCierre(undefined);
    setToken(nuevo);
    setEpoca((actual) => actual + 1);
  }, []);

  const cerrarSesion = useCallback(
    (motivo?: string) => {
      controlador.current.abort();
      controlador.current = new AbortController();
      void queryClient.cancelQueries({ queryKey: [RAIZ_CONSULTAS] });
      queryClient.removeQueries({ queryKey: [RAIZ_CONSULTAS] });
      setToken(null);
      setMotivoCierre(motivo);
      setEpoca((actual) => actual + 1);
    },
    [queryClient],
  );

  const valor = useMemo<SesionContexto>(
    () => ({
      token,
      epoca,
      senal: () => controlador.current.signal,
      motivoCierre,
      iniciarSesion,
      cerrarSesion,
    }),
    [token, epoca, motivoCierre, iniciarSesion, cerrarSesion],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
