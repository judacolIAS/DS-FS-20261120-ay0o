import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { FormProvider } from 'react-hook-form';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/shared/components/page-header';
import { isApiError } from '@/shared/api/api-error';
import { useZodForm } from '@/shared/forms/use-zod-form';
import { CAMPANA_ACTUAL, consultarResumen } from './api';
import { BuscarAsesoraForm } from './buscar-asesora-form';
import { esErrorDeSesion, mensajeDeError } from './errores';
import { LINEA_VACIA, pedidoSchema } from './esquema';
import { IniciarSesionForm } from './iniciar-sesion-form';
import { PedidoForm } from './pedido-form';
import { ResumenAsesoraCard } from './resumen-asesora-card';
import { SesionProvider } from './sesion';
import { RAIZ_CONSULTAS, useSesion } from './sesion-contexto';
import { formatearPesos } from './formato';
import { useEnLinea } from './use-en-linea';
import { useEnvioPedido } from './use-envio-pedido';

const MENSAJE_SESION_EXPIRADA = 'La sesión expiró o el token no es válido. Inicia sesión de nuevo.';

/** Pantalla "Pedido de campaña". La sesión (token, caché, borrador) vive solo en memoria. */
export function PedidoCampanaPage() {
  return (
    <SesionProvider>
      <PedidoCampanaContenido />
    </SesionProvider>
  );
}

function PedidoCampanaContenido() {
  const sesion = useSesion();
  return (
    <>
      <PageHeader
        title="Pedido de campaña"
        description={`Consulta el resumen de una asesora de tu zona y registra su pedido de la campaña ${CAMPANA_ACTUAL}.`}
        actions={
          sesion.token !== null ? (
            <Button type="button" variant="outline" onClick={() => sesion.cerrarSesion()}>
              Cerrar sesión
            </Button>
          ) : undefined
        }
      />
      {sesion.token === null ? <IniciarSesionForm /> : <PantallaPedido key={sesion.epoca} />}
    </>
  );
}

function PantallaPedido() {
  const sesion = useSesion();
  const token = sesion.token ?? '';
  const queryClient = useQueryClient();
  const enLinea = useEnLinea();
  const [codigoBuscado, setCodigoBuscado] = useState<string>();
  const formulario = useZodForm(pedidoSchema, { lineas: [{ ...LINEA_VACIA }] });

  const claveResumen = [RAIZ_CONSULTAS, sesion.epoca, 'resumen', CAMPANA_ACTUAL, codigoBuscado];
  const resumen = useQuery({
    queryKey: claveResumen,
    queryFn: ({ signal }) =>
      consultarResumen(token, codigoBuscado ?? '', AbortSignal.any([signal, sesion.senal()])),
    enabled: codigoBuscado !== undefined,
    // Sin sondeo ni refrescos automáticos: el resumen solo se vuelve a pedir al registrar un pedido.
    refetchInterval: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: Infinity,
  });

  const envio = useEnvioPedido({
    token,
    senal: sesion.senal,
    epoca: sesion.epoca,
    alRegistrar: () => void queryClient.invalidateQueries({ queryKey: claveResumen }),
    alExpirarSesion: () => sesion.cerrarSesion(MENSAJE_SESION_EXPIRADA),
  });

  useEffect(() => {
    if (resumen.isError && esErrorDeSesion(resumen.error)) {
      sesion.cerrarSesion(MENSAJE_SESION_EXPIRADA);
    }
  }, [resumen.isError, resumen.error, sesion]);

  const avisoExito = useRef<HTMLDivElement>(null);
  const registrado = envio.estado.fase === 'registrado';
  useEffect(() => {
    // El botón enviado quedó deshabilitado y perdió el foco: se lleva al aviso de éxito.
    if (registrado) {
      avisoExito.current?.focus();
    }
  }, [registrado]);

  const ocupado = envio.estado.fase === 'enviando' || envio.estado.fase === 'incierto';

  return (
    <div className="space-y-6">
      {!enLinea && envio.estado.fase !== 'incierto' && (
        <p role="status" className="bg-muted rounded-md border px-3 py-2 text-sm">
          Sin conexión. Los datos ya cargados y tu borrador se conservan; las consultas se reanudan
          cuando vuelva la conexión.
        </p>
      )}
      <BuscarAsesoraForm
        deshabilitado={ocupado}
        alBuscar={(codigo) => {
          if (codigo === codigoBuscado) {
            void resumen.refetch();
          }
          setCodigoBuscado(codigo);
        }}
      />

      {resumen.isFetching && resumen.data === undefined && (
        <p role="status" className="text-muted-foreground">
          Cargando resumen…
        </p>
      )}
      {resumen.isError && !esErrorDeSesion(resumen.error) && (
        <Alert variant="destructive">
          <AlertTitle>No se pudo cargar el resumen</AlertTitle>
          <AlertDescription className="space-y-2 text-foreground!">
            <p>{mensajeDeError(resumen.error)}</p>
            {isApiError(resumen.error) && resumen.error.requestId !== undefined && (
              <p className="text-sm">Referencia: {resumen.error.requestId}</p>
            )}
            {resumen.error.name === 'ApiError' &&
              ['network', 'timeout'].includes((resumen.error as { kind?: string }).kind ?? '') && (
                <Button type="button" variant="outline" onClick={() => void resumen.refetch()}>
                  Reintentar
                </Button>
              )}
          </AlertDescription>
        </Alert>
      )}

      {envio.estado.fase === 'registrado' && (
        <Alert role="status" tabIndex={-1} ref={avisoExito}>
          <AlertTitle>Pedido {envio.estado.pedido.numeroPedido} registrado</AlertTitle>
          <AlertDescription className="text-foreground!">
            Valor a precio de catálogo: {formatearPesos(envio.estado.pedido.valorCatalogo)}, de los
            cuales {formatearPesos(envio.estado.pedido.valorAyudasVenta)} son ayudas de venta.
          </AlertDescription>
        </Alert>
      )}

      {resumen.data !== undefined && (
        <>
          <ResumenAsesoraCard resumen={resumen.data} />
          <FormProvider {...formulario}>
            <form
              noValidate
              aria-label={`Pedido para ${resumen.data.nombre}`}
              onSubmit={formulario.handleSubmit((valores) =>
                envio.enviar({ codigoAsesora: resumen.data.codigo, lineas: valores.lineas }),
              )}
            >
              <PedidoForm
                estado={envio.estado}
                sinConexion={!enLinea}
                alReintentar={envio.reintentar}
              />
            </form>
          </FormProvider>
        </>
      )}
    </div>
  );
}
