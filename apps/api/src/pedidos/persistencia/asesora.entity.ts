import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'asesora' })
export class Asesora {
  @PrimaryColumn({ type: 'varchar', length: 7 })
  codigo!: string;

  @Column({ type: 'text' })
  nombre!: string;

  /** Dato personal (Ley 1581): nunca sale de la API completo. */
  @Column({ type: 'varchar', length: 20 })
  cedula!: string;

  /** Dato personal: no se expone en ningún endpoint. */
  @Column({ type: 'varchar', length: 15 })
  celular!: string;

  /** Dato personal: solo se expone enmascarado. */
  @Column({ name: 'cuenta_pago', type: 'text' })
  cuentaPago!: string;

  @Column({ type: 'varchar', length: 5 })
  zona!: string;

  @Column({ type: 'varchar', length: 10 })
  tipo!: 'asesora' | 'empresaria';

  @Column({ name: 'cupo_credito', type: 'integer' })
  cupoCredito!: number;

  @Column({ name: 'saldo_pendiente', type: 'integer' })
  saldoPendiente!: number;
}
