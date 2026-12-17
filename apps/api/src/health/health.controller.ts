import { Controller, Get, Logger, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  type HealthIndicatorResult,
  HealthIndicatorService,
} from '@nestjs/terminus';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { getRequestId } from '../common/http/request-context.middleware';
import { toSafeErrorFields } from './safe-error';

export const DATABASE_PING_TIMEOUT_MS = 3_000;

class PingTimeoutError extends Error {
  constructor() {
    super(`timeout of ${DATABASE_PING_TIMEOUT_MS}ms exceeded`);
    this.name = 'PingTimeoutError';
  }
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new PingTimeoutError()), DATABASE_PING_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly health: HealthCheckService,
    private readonly indicators: HealthIndicatorService,
    private readonly dataSource: DataSource,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness: the process is running (no dependencies checked)' })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @HealthCheck()
  @ApiOperation({ summary: 'Readiness: the database accepts queries (503 otherwise)' })
  ready(@Res({ passthrough: true }) res: Response) {
    const requestId = getRequestId(res);
    return this.health.check([() => this.checkDatabase(requestId)]);
  }

  /**
   * Same probe and response shape as Terminus' TypeOrmHealthIndicator (`SELECT 1`, 3 s limit), but the
   * underlying failure is logged (never returned to the client) so a 503 can be diagnosed afterwards.
   */
  private async checkDatabase(requestId: string | undefined): Promise<HealthIndicatorResult> {
    const indicator = this.indicators.check('database');
    try {
      await withTimeout(this.dataSource.query('SELECT 1'));
      return indicator.up();
    } catch (error) {
      this.logger.warn({
        msg: 'readiness check failed',
        check: 'database',
        requestId,
        ...toSafeErrorFields(error),
      });
      return error instanceof PingTimeoutError
        ? indicator.down({ message: error.message })
        : indicator.down();
    }
  }
}
