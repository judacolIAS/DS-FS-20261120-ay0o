import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Corte vertical de pedidos: datos de referencia por campaña, asesora y pedido (con sus líneas). */
export class PedidosCampana1781000000000 implements MigrationInterface {
  name = 'PedidosCampana1781000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE campana (
        codigo varchar(8) PRIMARY KEY CHECK (codigo ~ '^C[0-9]{2}-[0-9]{4}$'),
        pedido_minimo integer NOT NULL CHECK (pedido_minimo > 0)
      )`);
    await queryRunner.query(`
      CREATE TABLE producto_campana (
        campana varchar(8) NOT NULL REFERENCES campana (codigo),
        codigo varchar(6) NOT NULL CHECK (codigo ~ '^(P-[0-9]{4}|AV-[0-9]{3})$'),
        descripcion text NOT NULL,
        tipo varchar(12) NOT NULL CHECK (tipo IN ('producto', 'ayuda_venta')),
        precio_catalogo integer NOT NULL CHECK (precio_catalogo > 0),
        PRIMARY KEY (campana, codigo)
      )`);
    await queryRunner.query(`
      CREATE TABLE escala_ganancia (
        campana varchar(8) NOT NULL REFERENCES campana (codigo),
        desde_valor integer NOT NULL CHECK (desde_valor >= 0),
        porcentaje smallint NOT NULL CHECK (porcentaje BETWEEN 0 AND 100),
        PRIMARY KEY (campana, desde_valor)
      )`);
    await queryRunner.query(`
      CREATE TABLE asesora (
        codigo varchar(7) PRIMARY KEY CHECK (codigo ~ '^A-[0-9]{5}$'),
        nombre text NOT NULL,
        cedula varchar(20) NOT NULL,
        celular varchar(15) NOT NULL,
        cuenta_pago text NOT NULL,
        zona varchar(5) NOT NULL CHECK (zona ~ '^Z-[0-9]{3}$'),
        tipo varchar(10) NOT NULL CHECK (tipo IN ('asesora', 'empresaria')),
        cupo_credito integer NOT NULL CHECK (cupo_credito >= 0),
        saldo_pendiente integer NOT NULL CHECK (saldo_pendiente >= 0)
      )`);
    await queryRunner.query('CREATE SEQUENCE pedido_secuencia_seq');
    await queryRunner.query(`
      CREATE TABLE pedido (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        secuencia bigint NOT NULL DEFAULT nextval('pedido_secuencia_seq') UNIQUE,
        campana varchar(8) NOT NULL REFERENCES campana (codigo),
        numero text GENERATED ALWAYS AS (substring(campana from 1 for 3) || '-' || lpad(secuencia::text, 6, '0')) STORED UNIQUE,
        asesora_codigo varchar(7) NOT NULL REFERENCES asesora (codigo),
        lineas jsonb NOT NULL CHECK (jsonb_typeof(lineas) = 'array' AND jsonb_array_length(lineas) BETWEEN 1 AND 20),
        valor_productos integer NOT NULL CHECK (valor_productos >= 0),
        valor_ayudas_venta integer NOT NULL CHECK (valor_ayudas_venta >= 0),
        estado varchar(12) NOT NULL DEFAULT 'REGISTRADO' CHECK (estado IN ('REGISTRADO')),
        lider_sub varchar(64),
        idempotency_key varchar(128),
        huella_solicitud char(64),
        creado_en timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_pedido_idempotencia CHECK (
          (idempotency_key IS NULL AND huella_solicitud IS NULL)
          OR (idempotency_key IS NOT NULL AND huella_solicitud IS NOT NULL AND lider_sub IS NOT NULL)
        )
      )`);
    // Cubre el resumen: conteo y sumas por asesora y campaña sin leer las filas del pedido.
    await queryRunner.query(`
      CREATE INDEX ix_pedido_campana_asesora ON pedido (campana, asesora_codigo)
        INCLUDE (valor_productos, valor_ayudas_venta)`);
    // La unicidad (campaña, líder, clave) es lo que hace segura la idempotencia ante carreras.
    await queryRunner.query(`
      CREATE UNIQUE INDEX ux_pedido_idempotencia ON pedido (campana, lider_sub, idempotency_key)
        WHERE idempotency_key IS NOT NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE pedido');
    await queryRunner.query('DROP SEQUENCE pedido_secuencia_seq');
    await queryRunner.query('DROP TABLE asesora');
    await queryRunner.query('DROP TABLE escala_ganancia');
    await queryRunner.query('DROP TABLE producto_campana');
    await queryRunner.query('DROP TABLE campana');
  }
}
