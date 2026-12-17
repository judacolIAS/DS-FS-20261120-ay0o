import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { ResumenAsesora } from './api';
import { formatearPesos } from './formato';

/** Muestra solo lo que devuelve la API: documento y cuenta ya vienen enmascarados (solo los 4 últimos dígitos, el resto como X). */
export function ResumenAsesoraCard({ resumen }: { resumen: ResumenAsesora }) {
  const datos: [string, string][] = [
    ['Pedidos registrados', String(resumen.pedidos)],
    ['Valor acumulado de la campaña', formatearPesos(resumen.valorEscala)],
    ['Porcentaje de ganancia', `${resumen.porcentajeGanancia} %`],
    ['Ganancia estimada', formatearPesos(resumen.gananciaEstimada)],
    ['Cupo disponible', formatearPesos(resumen.cupoDisponible)],
  ];
  return (
    <Card aria-labelledby="titulo-resumen">
      <CardHeader>
        <CardTitle>
          <h2 id="titulo-resumen" className="text-lg font-semibold">
            Resumen de {resumen.nombre}
          </h2>
        </CardTitle>
        <p className="text-muted-foreground text-sm">
          Código {resumen.codigo} · Zona {resumen.zona} · Cédula {resumen.cedula} · Cuenta de pago{' '}
          {resumen.cuentaPago}
        </p>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {datos.map(([etiqueta, valor]) => (
            <div key={etiqueta}>
              <dt className="text-muted-foreground text-sm">{etiqueta}</dt>
              <dd className="text-lg font-semibold">{valor}</dd>
            </div>
          ))}
        </dl>
        <p className="text-muted-foreground mt-4 text-sm">
          El valor acumulado y la ganancia no incluyen las ayudas de venta; el cupo sí las
          descuenta.
        </p>
      </CardContent>
    </Card>
  );
}
