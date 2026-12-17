import { z } from 'zod';

/** Mismas reglas que el servidor (RegistrarPedidoDto): ver apps/api/src/pedidos/http/dto.ts. */
export const FORMATO_CODIGO_ASESORA = /^A-\d{5}$/;
export const FORMATO_CODIGO_PRODUCTO = /^(P-\d{4}|AV-\d{3})$/;
export const MAX_LINEAS = 20;

export const buscarAsesoraSchema = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(FORMATO_CODIGO_ASESORA, 'Formato esperado: A- y 5 dígitos, por ejemplo A-10233.'),
});

const lineaSchema = z.object({
  codigoProducto: z
    .string()
    .trim()
    .toUpperCase()
    .regex(FORMATO_CODIGO_PRODUCTO, 'Formato esperado: P- y 4 dígitos, o AV- y 3 dígitos.'),
  cantidad: z
    .number({ error: 'Ingresa la cantidad como un número entero.' })
    .int('La cantidad debe ser un número entero.')
    .min(1, 'La cantidad mínima es 1.')
    .max(24, 'La cantidad máxima es 24.'),
});

export const pedidoSchema = z.object({
  lineas: z
    .array(lineaSchema)
    .min(1, 'Agrega al menos una línea.')
    .max(MAX_LINEAS, `Un pedido puede tener como máximo ${MAX_LINEAS} líneas.`)
    .superRefine((lineas, ctx) => {
      const vistos = new Set<string>();
      lineas.forEach((linea, indice) => {
        if (vistos.has(linea.codigoProducto)) {
          ctx.addIssue({
            code: 'custom',
            path: [indice, 'codigoProducto'],
            message: 'El producto está repetido; agrupa la cantidad en una sola línea.',
          });
        }
        vistos.add(linea.codigoProducto);
      });
    }),
});

export type PedidoFormulario = z.input<typeof pedidoSchema>;
export type PedidoValidado = z.output<typeof pedidoSchema>;

export const iniciarSesionSchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^[\w-]+\.[\w-]+\.[\w-]*$/, 'Pega un token JWT con tres partes separadas por puntos.'),
});

/** Los códigos AV- son ayudas de venta (no hay endpoint de catálogo; el prefijo es la única señal). */
export const esAyudaDeVenta = (codigoProducto: string): boolean =>
  codigoProducto.trim().toUpperCase().startsWith('AV-');

export const LINEA_VACIA = { codigoProducto: '', cantidad: 1 } as const;
