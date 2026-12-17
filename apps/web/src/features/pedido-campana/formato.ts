const pesos = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** Solo para mostrar: los cálculos siguen en enteros. */
export const formatearPesos = (valor: number): string => pesos.format(valor);
