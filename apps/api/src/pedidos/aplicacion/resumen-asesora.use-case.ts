import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ErrorNegocio } from '../dominio/errores';
import {
  calcularCupoDisponible,
  calcularGanancia,
  enmascararUltimosCuatro,
  porcentajeParaValor,
} from '../dominio/politicas';
import type { ResumenAsesoraRespuesta } from '../http/dto';
import { Asesora } from '../persistencia/asesora.entity';
import { ReferenciaRepository } from '../persistencia/referencia.repository';

/** Caso de uso: resumen de una asesora en la campaña (agregado en la base de datos). */
@Injectable()
export class ResumenAsesoraUseCase {
  constructor(
    private readonly dataSource: DataSource,
    private readonly referencia: ReferenciaRepository,
  ) {}

  async ejecutar(entrada: {
    campana: string;
    codigo: string;
    zonaLider: string;
  }): Promise<ResumenAsesoraRespuesta> {
    await this.referencia.pedidoMinimo(this.dataSource, entrada.campana); // 404 si no existe
    const asesora = await this.dataSource.manager.findOne(Asesora, {
      where: { codigo: entrada.codigo },
    });
    if (asesora === null) {
      throw new ErrorNegocio('ASESORA_NO_ENCONTRADA', 'La asesora no existe.');
    }
    if (asesora.zona !== entrada.zonaLider) {
      throw new ErrorNegocio('ZONA_NO_PERMITIDA', 'La asesora pertenece a otra zona.');
    }

    const [consumo, escala] = await Promise.all([
      this.referencia.consumo(this.dataSource, entrada.campana, asesora.codigo),
      this.referencia.escala(this.dataSource, entrada.campana),
    ]);
    // Ayudas de venta: consumen cupo, pero no cuentan para escala ni ganancia.
    const valorEscala = consumo.valorProductos;
    const porcentajeGanancia = porcentajeParaValor(valorEscala, escala);
    return {
      codigo: asesora.codigo,
      nombre: asesora.nombre,
      zona: asesora.zona,
      cedula: enmascararUltimosCuatro(asesora.cedula),
      cuentaPago: enmascararUltimosCuatro(asesora.cuentaPago),
      pedidos: consumo.pedidos,
      valorEscala,
      porcentajeGanancia,
      gananciaEstimada: calcularGanancia(valorEscala, porcentajeGanancia),
      cupoDisponible: calcularCupoDisponible({
        cupoCredito: asesora.cupoCredito,
        saldoPendiente: asesora.saldoPendiente,
        valorConsumidoCampana: consumo.valorProductos + consumo.valorAyudasVenta,
      }),
    };
  }
}
