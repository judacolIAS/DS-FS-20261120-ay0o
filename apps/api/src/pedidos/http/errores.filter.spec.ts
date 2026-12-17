import { rutaDeCampo } from './errores.filter';

describe('rutaDeCampo', () => {
  it.each([
    ['lineas.1.cantidad', 'lineas[1].cantidad'],
    ['lineas.12.codigoProducto', 'lineas[12].codigoProducto'],
    ['codigoAsesora', 'codigoAsesora'],
    ['lineas', 'lineas'],
  ])('%s -> %s', (entrada, esperado) => {
    expect(rutaDeCampo(entrada)).toBe(esperado);
  });
});
