import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { LineaPedido } from '../dominio/politicas';

/** Agregado Pedido: las líneas viven dentro del pedido (jsonb) como instantánea inmutable. */
@Entity({ name: 'pedido' })
export class Pedido {
  @PrimaryGeneratedColumn('identity', { type: 'bigint', generatedIdentity: 'ALWAYS' })
  id!: string;

  /** Generado por la base de datos (secuencia), no por MAX+1. */
  @Column({ type: 'bigint', insert: false, update: false })
  secuencia!: string;

  /** Columna generada: `C<nn>-<secuencia con 6 dígitos>` (p. ej. C14-000414). */
  @Column({ type: 'text', insert: false, update: false })
  numero!: string;

  @Column({ type: 'varchar', length: 8 })
  campana!: string;

  @Column({ name: 'asesora_codigo', type: 'varchar', length: 7 })
  asesoraCodigo!: string;

  @Column({ type: 'jsonb' })
  lineas!: LineaPedido[];

  @Column({ name: 'valor_productos', type: 'integer' })
  valorProductos!: number;

  @Column({ name: 'valor_ayudas_venta', type: 'integer' })
  valorAyudasVenta!: number;

  @Column({ type: 'varchar', length: 12, default: 'REGISTRADO' })
  estado!: 'REGISTRADO';

  /** Usuario líder (claim `sub`) que registró el pedido; ámbito de la idempotencia. */
  @Column({ name: 'lider_sub', type: 'varchar', length: 64, nullable: true })
  liderSub!: string | null;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 128, nullable: true })
  idempotencyKey!: string | null;

  @Column({ name: 'huella_solicitud', type: 'char', length: 64, nullable: true })
  huellaSolicitud!: string | null;

  @Column({ name: 'creado_en', type: 'timestamptz', insert: false, update: false })
  creadoEn!: Date;
}
