import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { getRequestId } from '../../common/http/request-context.middleware';
import { type CampoInvalido, type CodigoError, ErrorNegocio } from '../dominio/errores';

const ESTADO_POR_CODIGO: Record<CodigoError, number> = {
  FORMATO_INVALIDO: 400,
  NO_AUTENTICADO: 401,
  ROL_NO_PERMITIDO: 403,
  ZONA_NO_PERMITIDA: 403,
  CAMPANA_NO_ENCONTRADA: 404,
  ASESORA_NO_ENCONTRADA: 404,
  PRODUCTO_NO_ENCONTRADO: 404,
  CUPO_INSUFICIENTE: 409,
  CLAVE_IDEMPOTENCIA_REUTILIZADA: 409,
  PEDIDO_MINIMO_NO_ALCANZADO: 422,
};

interface CuerpoError {
  codigo: string;
  mensaje: string;
  campos: CampoInvalido[];
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

/** `lineas.1.cantidad` (class-validator) -> `lineas[1].cantidad` (contrato). */
export function rutaDeCampo(ruta: string): string {
  return ruta.replace(/\.(\d+)(?=\.|$)/g, '[$1]');
}

function camposDeValidacion(respuesta: unknown): CampoInvalido[] {
  const errores = esRegistro(respuesta) && Array.isArray(respuesta.errors) ? respuesta.errors : [];
  return errores.flatMap((error: unknown) => {
    if (!esRegistro(error) || typeof error.field !== 'string' || !Array.isArray(error.messages)) {
      return [];
    }
    const campo = rutaDeCampo(error.field);
    return error.messages.map((mensaje: unknown) => ({ campo, mensaje: String(mensaje) }));
  });
}

/**
 * Traduce excepciones de los endpoints de pedidos al cuerpo del contrato
 * `{codigo, mensaje, campos}`. Los errores inesperados no filtran detalles (solo se registran).
 */
@Catch()
export class ErroresContratoFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErroresContratoFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<Request>();
    const requestId = getRequestId(res);

    let estado = 500;
    let cuerpo: CuerpoError = {
      codigo: 'ERROR_INTERNO',
      mensaje: 'No se pudo completar la solicitud.',
      campos: [],
    };

    if (exception instanceof ErrorNegocio) {
      estado = ESTADO_POR_CODIGO[exception.codigo];
      cuerpo = { codigo: exception.codigo, mensaje: exception.message, campos: exception.campos };
    } else if (exception instanceof HttpException && exception.getStatus() === 400) {
      estado = 400;
      cuerpo = {
        codigo: 'FORMATO_INVALIDO',
        mensaje: 'La solicitud tiene datos inválidos.',
        campos: camposDeValidacion(exception.getResponse()),
      };
    } else {
      this.logger.error({
        msg: 'error inesperado en pedidos',
        requestId,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        errorName: exception instanceof Error ? exception.name : typeof exception,
      });
    }

    if (!res.headersSent) {
      // Respuestas personalizadas: nunca se almacenan en cachés intermedias.
      res.setHeader('Cache-Control', 'no-store');
      res.status(estado).json(cuerpo);
    }
  }
}
