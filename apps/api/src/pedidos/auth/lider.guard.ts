import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  createParamDecorator,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Env } from '../../config/env.validation';
import { ErrorNegocio } from '../dominio/errores';
import { verificarJwt } from './jwt-hs256';

export interface Lider {
  sub: string;
  zona: string;
}

type SolicitudAutenticada = Request & { lider?: Lider };

/** Exige `Authorization: Bearer <JWT HS256>` firmado con JWT_SECRET, rol `lider` y zona válida. */
@Injectable()
export class LiderGuard implements CanActivate {
  private readonly secreto: string;

  constructor(config: ConfigService<Env, true>) {
    this.secreto = config.get('JWT_SECRET', { infer: true });
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<SolicitudAutenticada>();
    const encabezado = req.header('authorization') ?? '';
    const [esquema, token, ...resto] = encabezado.split(' ');
    const claims =
      esquema === 'Bearer' && token !== undefined && token !== '' && resto.length === 0
        ? verificarJwt(token, this.secreto)
        : null;
    if (claims === null) {
      throw new ErrorNegocio('NO_AUTENTICADO', 'Token ausente, inválido o vencido.');
    }
    if (claims.rol !== 'lider') {
      throw new ErrorNegocio('ROL_NO_PERMITIDO', 'El rol no puede operar pedidos.');
    }
    req.lider = { sub: claims.sub, zona: claims.zona };
    return true;
  }
}

export const LiderActual = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Lider => {
    const lider = context.switchToHttp().getRequest<SolicitudAutenticada>().lider;
    if (lider === undefined) {
      throw new ErrorNegocio('NO_AUTENTICADO', 'Token ausente, inválido o vencido.');
    }
    return lider;
  },
);
