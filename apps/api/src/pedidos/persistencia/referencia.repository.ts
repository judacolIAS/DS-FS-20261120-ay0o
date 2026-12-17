import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { ErrorNegocio } from '../dominio/errores';
import type { ProductoCatalogo, TipoProducto, TramoEscala } from '../dominio/politicas';

export interface ConsumoCampana {
  pedidos: number;
  valorProductos: number;
  valorAyudasVenta: number;
}

type Consultable = Pick<EntityManager, 'query'>;

/**
 * Lectura de datos de referencia por campaña (lista de precios, escala, pedido mínimo) y del
 * consumo agregado de una asesora. Las consultas son parametrizadas y el agregado usa
 * `ix_pedido_campana_asesora` (solo índice): no se cargan pedidos ni líneas en Node.
 */
@Injectable()
export class ReferenciaRepository {
  constructor(private readonly dataSource: DataSource) {}

  get lectura(): Consultable {
    return this.dataSource;
  }

  async pedidoMinimo(db: Consultable, campana: string): Promise<number> {
    const filas = await db.query<{ pedido_minimo: number }[]>(
      'SELECT pedido_minimo FROM campana WHERE codigo = $1',
      [campana],
    );
    const fila = filas[0];
    if (fila === undefined) {
      throw new ErrorNegocio('CAMPANA_NO_ENCONTRADA', `La campaña ${campana} no existe.`);
    }
    return fila.pedido_minimo;
  }

  async escala(db: Consultable, campana: string): Promise<TramoEscala[]> {
    const filas = await db.query<{ desde_valor: number; porcentaje: number }[]>(
      'SELECT desde_valor, porcentaje FROM escala_ganancia WHERE campana = $1 ORDER BY desde_valor',
      [campana],
    );
    return filas.map((fila) => ({ desdeValor: fila.desde_valor, porcentaje: fila.porcentaje }));
  }

  async catalogo(
    db: Consultable,
    campana: string,
    codigos: readonly string[],
  ): Promise<Map<string, ProductoCatalogo>> {
    const filas = await db.query<{ codigo: string; tipo: TipoProducto; precio_catalogo: number }[]>(
      'SELECT codigo, tipo, precio_catalogo FROM producto_campana WHERE campana = $1 AND codigo = ANY($2)',
      [campana, codigos],
    );
    return new Map(
      filas.map((fila) => [
        fila.codigo,
        { codigo: fila.codigo, tipo: fila.tipo, precioCatalogo: fila.precio_catalogo },
      ]),
    );
  }

  async consumo(db: Consultable, campana: string, codigoAsesora: string): Promise<ConsumoCampana> {
    const filas = await db.query<
      { pedidos: number; valor_productos: string; valor_ayudas: string }[]
    >(
      `SELECT count(*)::int AS pedidos,
              COALESCE(sum(valor_productos), 0) AS valor_productos,
              COALESCE(sum(valor_ayudas_venta), 0) AS valor_ayudas
         FROM pedido WHERE campana = $1 AND asesora_codigo = $2`,
      [campana, codigoAsesora],
    );
    const fila = filas[0];
    return {
      pedidos: fila?.pedidos ?? 0,
      valorProductos: Number(fila?.valor_productos ?? 0),
      valorAyudasVenta: Number(fila?.valor_ayudas ?? 0),
    };
  }
}
