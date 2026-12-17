import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { RegistrarPedidoUseCase } from '../aplicacion/registrar-pedido.use-case';
import { ResumenAsesoraUseCase } from '../aplicacion/resumen-asesora.use-case';
import { type Lider, LiderActual, LiderGuard } from '../auth/lider.guard';
import { ErrorNegocio } from '../dominio/errores';
import {
  CampanaParams,
  type PedidoRegistradoRespuesta,
  RegistrarPedidoDto,
  ResumenParams,
  type ResumenAsesoraRespuesta,
} from './dto';
import { ErroresContratoFilter } from './errores.filter';

const CLAVE_IDEMPOTENCIA = /^[A-Za-z0-9._:-]{1,128}$/;

function validarClave(clave: string | undefined): string | undefined {
  if (clave !== undefined && !CLAVE_IDEMPOTENCIA.test(clave)) {
    throw new ErrorNegocio('FORMATO_INVALIDO', 'La solicitud tiene datos inválidos.', [
      {
        campo: 'Idempotency-Key',
        mensaje:
          'Debe tener de 1 a 128 caracteres: letras, dígitos, punto, guion, guion bajo o dos puntos.',
      },
    ]);
  }
  return clave;
}

/** Controlador delgado: autentica, valida formato y delega en los casos de uso. */
@ApiTags('pedidos')
@ApiBearerAuth()
@Controller('v1/campanas/:campana')
@UseGuards(LiderGuard)
@UseFilters(ErroresContratoFilter)
export class PedidosController {
  constructor(
    private readonly registrarPedido: RegistrarPedidoUseCase,
    private readonly resumenAsesora: ResumenAsesoraUseCase,
  ) {}

  @Post('pedidos')
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Recomendado: evita registrar dos veces el mismo pedido ante reintentos.',
  })
  registrar(
    @Param() params: CampanaParams,
    @Body() cuerpo: RegistrarPedidoDto,
    @LiderActual() lider: Lider,
    @Headers('idempotency-key') clave?: string,
  ): Promise<PedidoRegistradoRespuesta> {
    return this.registrarPedido.ejecutar({
      campana: params.campana,
      codigoAsesora: cuerpo.codigoAsesora,
      lineas: cuerpo.lineas,
      lider,
      claveIdempotencia: validarClave(clave),
    });
  }

  @Get('asesoras/:codigo/resumen')
  @Header('Cache-Control', 'no-store')
  resumen(
    @Param() params: ResumenParams,
    @LiderActual() lider: Lider,
  ): Promise<ResumenAsesoraRespuesta> {
    return this.resumenAsesora.ejecutar({
      campana: params.campana,
      codigo: params.codigo,
      zonaLider: lider.zona,
    });
  }
}
