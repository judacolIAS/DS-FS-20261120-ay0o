import { useEffect, useRef } from 'react';
import { useFieldArray, useFormContext, type FieldPath } from 'react-hook-form';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { camposDelServidor, mensajeDeError } from './errores';
import { esAyudaDeVenta, LINEA_VACIA, MAX_LINEAS, type PedidoFormulario } from './esquema';
import type { EstadoEnvio } from './use-envio-pedido';

interface Props {
  estado: EstadoEnvio;
  sinConexion: boolean;
  alReintentar: () => void;
}

/** Líneas del pedido (RHF + Zod). Se bloquea mientras hay un envío en curso o incierto. */
export function PedidoForm({ estado, sinConexion, alReintentar }: Props) {
  const { register, control, watch, setError, setFocus, reset, formState } =
    useFormContext<PedidoFormulario>();
  const { fields, append, remove } = useFieldArray({ control, name: 'lineas' });
  const lineas = watch('lineas');
  const bloqueado = estado.fase === 'enviando' || estado.fase === 'incierto';
  const alertaRef = useRef<HTMLDivElement>(null);

  // Rechazo del servidor: cada error se asocia a su campo y el foco va al primero.
  useEffect(() => {
    if (estado.fase !== 'rechazado') {
      return;
    }
    const campos = camposDelServidor(estado.error);
    campos.forEach(({ ruta, mensaje }, indice) => {
      setError(ruta as FieldPath<PedidoFormulario>, { type: 'server', message: mensaje });
      if (indice === 0) {
        setFocus(ruta as FieldPath<PedidoFormulario>);
      }
    });
    if (campos.length === 0) {
      alertaRef.current?.focus();
    }
  }, [estado, setError, setFocus]);

  // Pedido registrado: el borrador ya cumplió su función.
  useEffect(() => {
    if (estado.fase === 'registrado') {
      reset({ lineas: [{ ...LINEA_VACIA }] });
    }
  }, [estado.fase, reset]);

  const errorDeLista = formState.errors.lineas?.root?.message ?? formState.errors.lineas?.message;

  return (
    <div className="space-y-4">
      {estado.fase === 'incierto' && (
        <Alert variant="destructive" role="alert" tabIndex={-1} ref={alertaRef}>
          <AlertTitle>No sabemos si el pedido se registró</AlertTitle>
          <AlertDescription className="space-y-2 text-foreground!">
            <p>
              {sinConexion
                ? 'Se perdió la conexión mientras se enviaba.'
                : 'El servidor no respondió.'}{' '}
              Tu pedido se conserva tal cual y se reintentará con la misma clave, así que no se
              duplicará. No lo vuelvas a digitar.
            </p>
            <Button type="button" onClick={alReintentar}>
              Reintentar ahora
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {estado.fase === 'enviando' && (
        <p role="status" className="text-muted-foreground text-sm">
          Enviando el pedido…
        </p>
      )}
      {estado.fase === 'rechazado' && (
        <Alert variant="destructive" role="alert" tabIndex={-1} ref={alertaRef}>
          <AlertTitle>No se registró el pedido</AlertTitle>
          <AlertDescription className="text-foreground!">
            {mensajeDeError(estado.error)}
          </AlertDescription>
        </Alert>
      )}
      {sinConexion && estado.fase !== 'incierto' && (
        <p role="status" className="text-sm">
          Sin conexión: puedes seguir digitando, el borrador se conserva mientras no cierres ni
          recargues esta pestaña.
        </p>
      )}

      <fieldset disabled={bloqueado} className="space-y-4">
        <legend className="text-base font-semibold">Líneas del pedido</legend>
        {fields.map((campo, indice) => {
          const errores = formState.errors.lineas?.[indice];
          const idCodigo = `linea-${campo.id}-codigo`;
          const idCantidad = `linea-${campo.id}-cantidad`;
          const ayuda = esAyudaDeVenta(lineas[indice]?.codigoProducto ?? '');
          return (
            <fieldset key={campo.id} className="rounded-md border p-3">
              <legend className="px-1 text-sm font-medium">Línea {indice + 1}</legend>
              <div className="flex flex-wrap items-start gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor={idCodigo}>Código de producto</Label>
                  <Input
                    id={idCodigo}
                    autoComplete="off"
                    aria-invalid={errores?.codigoProducto !== undefined}
                    aria-describedby={
                      errores?.codigoProducto === undefined ? undefined : `${idCodigo}-error`
                    }
                    {...register(`lineas.${indice}.codigoProducto`)}
                  />
                  {errores?.codigoProducto?.message !== undefined && (
                    <p id={`${idCodigo}-error`} className="text-destructive text-sm">
                      {errores.codigoProducto.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={idCantidad}>Cantidad</Label>
                  <Input
                    id={idCantidad}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={24}
                    className="w-28"
                    aria-invalid={errores?.cantidad !== undefined}
                    aria-describedby={
                      errores?.cantidad === undefined ? undefined : `${idCantidad}-error`
                    }
                    {...register(`lineas.${indice}.cantidad`, { valueAsNumber: true })}
                  />
                  {errores?.cantidad?.message !== undefined && (
                    <p id={`${idCantidad}-error`} className="text-destructive text-sm">
                      {errores.cantidad.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5 pt-6">
                  {(lineas[indice]?.codigoProducto ?? '').trim() !== '' && (
                    <Badge variant={ayuda ? 'secondary' : 'outline'}>
                      {ayuda ? 'Ayuda de venta' : 'Producto'}
                    </Badge>
                  )}
                </div>
                {fields.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-6"
                    onClick={() => remove(indice)}
                  >
                    Quitar<span className="sr-only"> línea {indice + 1}</span>
                  </Button>
                )}
              </div>
            </fieldset>
          );
        })}
        {errorDeLista !== undefined && (
          <p role="alert" className="text-destructive text-sm">
            {errorDeLista}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={fields.length >= MAX_LINEAS}
            onClick={() => append({ ...LINEA_VACIA })}
          >
            Agregar línea
          </Button>
          <Button type="submit" disabled={bloqueado}>
            {estado.fase === 'enviando' ? 'Enviando…' : 'Registrar pedido'}
          </Button>
        </div>
      </fieldset>
    </div>
  );
}
