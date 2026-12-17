import { DataSource } from 'typeorm';
import { Asesora } from '../../pedidos/persistencia/asesora.entity';
import { Pedido } from '../../pedidos/persistencia/pedido.entity';
import {
  ASESORAS,
  CAMPANA,
  ESCALA,
  pedidoHistoricoA10233,
  pedidosHistoricosA10587,
  PRODUCTOS,
} from './datos-c14';

/**
 * Siembra determinista y repetible de la campaña C14-2026: borra y vuelve a crear los datos de
 * negocio dentro de UNA transacción (si algo falla no queda nada a medias) y reinicia la
 * secuencia de pedidos, de modo que cada ejecución deja exactamente el mismo estado:
 * A-10233 -> C14-000001 y A-10587 -> C14-000002 a C14-000413 (el siguiente nuevo será 000414).
 */
export async function sembrar(dataSource: DataSource): Promise<{ pedidos: number }> {
  return dataSource.transaction(async (manager) => {
    await manager.query(
      'TRUNCATE TABLE pedido, asesora, producto_campana, escala_ganancia, campana RESTART IDENTITY CASCADE',
    );
    await manager.query('ALTER SEQUENCE pedido_secuencia_seq RESTART WITH 1');

    await manager.query('INSERT INTO campana (codigo, pedido_minimo) VALUES ($1, $2)', [
      CAMPANA.codigo,
      CAMPANA.pedidoMinimo,
    ]);
    for (const producto of PRODUCTOS) {
      await manager.query(
        'INSERT INTO producto_campana (campana, codigo, descripcion, tipo, precio_catalogo) VALUES ($1, $2, $3, $4, $5)',
        [
          CAMPANA.codigo,
          producto.codigo,
          producto.descripcion,
          producto.tipo,
          producto.precioCatalogo,
        ],
      );
    }
    for (const tramo of ESCALA) {
      await manager.query(
        'INSERT INTO escala_ganancia (campana, desde_valor, porcentaje) VALUES ($1, $2, $3)',
        [CAMPANA.codigo, tramo.desdeValor, tramo.porcentaje],
      );
    }
    await manager.insert(
      Asesora,
      ASESORAS.map((asesora) => ({ ...asesora })),
    );

    // Un INSERT por lotes conserva el orden: la secuencia se consume en el orden del arreglo.
    const historicos = [pedidoHistoricoA10233(), ...pedidosHistoricosA10587()];
    for (let desde = 0; desde < historicos.length; desde += 100) {
      await manager.insert(
        Pedido,
        historicos.slice(desde, desde + 100).map((pedido) => ({
          campana: CAMPANA.codigo,
          asesoraCodigo: pedido.asesoraCodigo,
          lineas: pedido.lineas,
          valorProductos: pedido.valorProductos,
          valorAyudasVenta: pedido.valorAyudasVenta,
        })),
      );
    }
    return { pedidos: historicos.length };
  });
}
