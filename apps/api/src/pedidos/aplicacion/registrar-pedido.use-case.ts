import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, QueryFailedError } from 'typeorm';
import type { Lider } from '../auth/lider.guard';
import { ErrorNegocio } from '../dominio/errores';
import {
  calcularCupoDisponible,
  huellaSolicitud,
  type LineaSolicitada,
  validarCupo,
  validarPedidoMinimo,
  validarSinProductosRepetidos,
  valorizarLineas,
} from '../dominio/politicas';
import type { PedidoRegistradoRespuesta } from '../http/dto';
import { Asesora } from '../persistencia/asesora.entity';
import { Pedido } from '../persistencia/pedido.entity';
import { ReferenciaRepository } from '../persistencia/referencia.repository';

export interface RegistrarPedidoEntrada {
  campana: string;
  codigoAsesora: string;
  lineas: readonly LineaSolicitada[];
  lider: Lider;
  /** Valor del encabezado Idempotency-Key; sin él no hay prevención de duplicados. */
  claveIdempotencia?: string;
}

const INDICE_IDEMPOTENCIA = 'ux_pedido_idempotencia';

function esViolacionDeIdempotencia(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const origen = error.driverError as { code?: string; constraint?: string } | undefined;
  return origen?.code === '23505' && origen.constraint === INDICE_IDEMPOTENCIA;
}

function respuestaDe(
  pedido: Pick<Pedido, 'numero' | 'valorProductos' | 'valorAyudasVenta'>,
): PedidoRegistradoRespuesta {
  return {
    numeroPedido: pedido.numero,
    valorCatalogo: pedido.valorProductos + pedido.valorAyudasVenta,
    valorAyudasVenta: pedido.valorAyudasVenta,
    estado: 'REGISTRADO',
  };
}

/** Caso de uso: registrar un pedido de forma atómica, idempotente y sin sobregirar el cupo. */
@Injectable()
export class RegistrarPedidoUseCase {
  constructor(
    private readonly dataSource: DataSource,
    private readonly referencia: ReferenciaRepository,
  ) {}

  async ejecutar(entrada: RegistrarPedidoEntrada): Promise<PedidoRegistradoRespuesta> {
    validarSinProductosRepetidos(entrada.lineas);
    const huella = huellaSolicitud(entrada.codigoAsesora, entrada.lineas);
    try {
      return await this.dataSource.transaction((manager) =>
        this.registrar(manager, entrada, huella),
      );
    } catch (error) {
      if (entrada.claveIdempotencia !== undefined && esViolacionDeIdempotencia(error)) {
        // Otra petición con la misma clave ganó la carrera: se responde como repetición.
        const existente = await this.buscarPorClave(this.dataSource.manager, entrada);
        if (existente !== null) {
          return this.responderRepeticion(existente, huella);
        }
      }
      throw error;
    }
  }

  private async registrar(
    manager: EntityManager,
    entrada: RegistrarPedidoEntrada,
    huella: string,
  ): Promise<PedidoRegistradoRespuesta> {
    const pedidoMinimo = await this.referencia.pedidoMinimo(manager, entrada.campana);
    await this.autorizarAsesora(manager, entrada);

    // Bloqueo pesimista de la fila de la asesora: serializa pedidos concurrentes de la misma
    // asesora. Todo lo que depende del cupo se calcula DESPUÉS de obtenerlo.
    const asesora = await manager.findOne(Asesora, {
      where: { codigo: entrada.codigoAsesora },
      lock: { mode: 'pessimistic_write' },
    });
    if (asesora === null) {
      throw new ErrorNegocio('ASESORA_NO_ENCONTRADA', 'La asesora no existe.');
    }

    // La repetición se evalúa antes del mínimo y del cupo (un pedido ya registrado sigue válido).
    const existente = await this.buscarPorClave(manager, entrada);
    if (existente !== null) {
      return this.responderRepeticion(existente, huella);
    }

    const catalogo = await this.referencia.catalogo(
      manager,
      entrada.campana,
      entrada.lineas.map((linea) => linea.codigoProducto),
    );
    const valor = valorizarLineas(entrada.lineas, catalogo);
    validarPedidoMinimo(valor.valorProductos, pedidoMinimo);

    const consumo = await this.referencia.consumo(manager, entrada.campana, asesora.codigo);
    const cupoDisponible = calcularCupoDisponible({
      cupoCredito: asesora.cupoCredito,
      saldoPendiente: asesora.saldoPendiente,
      valorConsumidoCampana: consumo.valorProductos + consumo.valorAyudasVenta,
    });
    validarCupo(valor.valorCatalogo, cupoDisponible);

    const resultado = await manager
      .createQueryBuilder()
      .insert()
      .into(Pedido)
      .values({
        campana: entrada.campana,
        asesoraCodigo: asesora.codigo,
        lineas: valor.lineas,
        valorProductos: valor.valorProductos,
        valorAyudasVenta: valor.valorAyudasVenta,
        liderSub: entrada.lider.sub,
        idempotencyKey: entrada.claveIdempotencia ?? null,
        huellaSolicitud: entrada.claveIdempotencia === undefined ? null : huella,
      })
      .returning('numero')
      .execute();
    const numero = (resultado.raw as { numero: string }[])[0]?.numero;
    if (numero === undefined) {
      throw new Error('El INSERT del pedido no devolvió el número generado.');
    }
    return respuestaDe({
      numero,
      valorProductos: valor.valorProductos,
      valorAyudasVenta: valor.valorAyudasVenta,
    });
  }

  /** 404 si no existe, 403 si es de otra zona. Se evalúa en toda petición, también en repeticiones. */
  private async autorizarAsesora(
    manager: EntityManager,
    entrada: RegistrarPedidoEntrada,
  ): Promise<void> {
    const asesora = await manager.findOne(Asesora, { where: { codigo: entrada.codigoAsesora } });
    if (asesora === null) {
      throw new ErrorNegocio('ASESORA_NO_ENCONTRADA', 'La asesora no existe.');
    }
    if (asesora.zona !== entrada.lider.zona) {
      throw new ErrorNegocio('ZONA_NO_PERMITIDA', 'La asesora pertenece a otra zona.');
    }
  }

  private buscarPorClave(
    manager: EntityManager,
    entrada: RegistrarPedidoEntrada,
  ): Promise<Pedido | null> {
    if (entrada.claveIdempotencia === undefined) {
      return Promise.resolve(null);
    }
    return manager.findOne(Pedido, {
      where: {
        campana: entrada.campana,
        liderSub: entrada.lider.sub,
        idempotencyKey: entrada.claveIdempotencia,
      },
    });
  }

  private responderRepeticion(existente: Pedido, huella: string): PedidoRegistradoRespuesta {
    if (existente.huellaSolicitud !== huella) {
      throw new ErrorNegocio(
        'CLAVE_IDEMPOTENCIA_REUTILIZADA',
        'La clave Idempotency-Key ya se usó con una solicitud diferente.',
      );
    }
    return respuestaDe(existente);
  }
}
