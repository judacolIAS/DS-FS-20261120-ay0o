import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CampanaParams {
  @IsString({ message: 'Debe ser texto.' })
  @Matches(/^C\d{2}-\d{4}$/, { message: 'Formato esperado: C<nn>-<año>, por ejemplo C14-2026.' })
  campana!: string;
}

export class ResumenParams extends CampanaParams {
  @IsString({ message: 'Debe ser texto.' })
  @Matches(/^A-\d{5}$/, { message: 'Formato esperado: A- y 5 dígitos.' })
  codigo!: string;
}

export class LineaPedidoDto {
  @IsString({ message: 'Debe ser texto.' })
  @Matches(/^(P-\d{4}|AV-\d{3})$/, {
    message: 'Formato esperado: P- y 4 dígitos o AV- y 3 dígitos.',
  })
  codigoProducto!: string;

  @IsInt({ message: 'Debe ser un entero.' })
  @Min(1, { message: 'La cantidad mínima es 1.' })
  @Max(24, { message: 'La cantidad máxima es 24.' })
  cantidad!: number;
}

export class RegistrarPedidoDto {
  @IsString({ message: 'Debe ser texto.' })
  @Matches(/^A-\d{5}$/, { message: 'Formato esperado: A- y 5 dígitos.' })
  codigoAsesora!: string;

  @IsArray({ message: 'Debe ser una lista de líneas.' })
  @ArrayMinSize(1, { message: 'Debe tener al menos 1 línea.' })
  @ArrayMaxSize(20, { message: 'Puede tener como máximo 20 líneas.' })
  @ValidateNested({ each: true })
  @Type(() => LineaPedidoDto)
  lineas!: LineaPedidoDto[];
}

/** Respuesta 201 (campos y tipos del contrato 4.2). */
export interface PedidoRegistradoRespuesta {
  numeroPedido: string;
  valorCatalogo: number;
  valorAyudasVenta: number;
  estado: 'REGISTRADO';
}

/** Respuesta 200 del resumen (campos y tipos del contrato 4.2). */
export interface ResumenAsesoraRespuesta {
  codigo: string;
  nombre: string;
  zona: string;
  cedula: string;
  cuentaPago: string;
  pedidos: number;
  valorEscala: number;
  porcentajeGanancia: number;
  gananciaEstimada: number;
  cupoDisponible: number;
}
