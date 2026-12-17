export type CodigoError =
  | 'FORMATO_INVALIDO'
  | 'NO_AUTENTICADO'
  | 'ROL_NO_PERMITIDO'
  | 'ZONA_NO_PERMITIDA'
  | 'CAMPANA_NO_ENCONTRADA'
  | 'ASESORA_NO_ENCONTRADA'
  | 'PRODUCTO_NO_ENCONTRADO'
  | 'CUPO_INSUFICIENTE'
  | 'CLAVE_IDEMPOTENCIA_REUTILIZADA'
  | 'PEDIDO_MINIMO_NO_ALCANZADO';

export interface CampoInvalido {
  campo: string;
  mensaje: string;
}

/** Error de negocio independiente de HTTP; la capa http lo traduce a estado y cuerpo. */
export class ErrorNegocio extends Error {
  constructor(
    readonly codigo: CodigoError,
    mensaje: string,
    readonly campos: CampoInvalido[] = [],
  ) {
    super(mensaje);
    this.name = 'ErrorNegocio';
  }
}
