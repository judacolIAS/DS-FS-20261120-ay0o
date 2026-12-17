import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RegistrarPedidoUseCase } from './aplicacion/registrar-pedido.use-case';
import { ResumenAsesoraUseCase } from './aplicacion/resumen-asesora.use-case';
import { LiderGuard } from './auth/lider.guard';
import { PedidosController } from './http/pedidos.controller';
import { Asesora } from './persistencia/asesora.entity';
import { Pedido } from './persistencia/pedido.entity';
import { ReferenciaRepository } from './persistencia/referencia.repository';

@Module({
  imports: [TypeOrmModule.forFeature([Asesora, Pedido])],
  controllers: [PedidosController],
  providers: [LiderGuard, ReferenciaRepository, RegistrarPedidoUseCase, ResumenAsesoraUseCase],
})
export class PedidosModule {}
