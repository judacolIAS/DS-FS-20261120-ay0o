import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

/** Only well-formed client ids are propagated; anything else is replaced to prevent log injection. */
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,128}$/;

/** The response header is the single source of truth for the correlation id. */
export function getRequestId(res: Response): string | undefined {
  const value = res.getHeader(REQUEST_ID_HEADER);
  return typeof value === 'string' ? value : undefined;
}

/**
 * Assigns/propagates a correlation id and logs one line per completed request.
 * Query strings, headers and bodies are deliberately never logged.
 */
export function requestContextMiddleware() {
  const logger = new Logger('HTTP');

  return (req: Request, res: Response, next: NextFunction): void => {
    const incoming = req.header(REQUEST_ID_HEADER);
    const requestId =
      incoming !== undefined && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader(REQUEST_ID_HEADER, requestId);

    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const entry = {
        msg: 'request completed',
        requestId,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        statusCode: res.statusCode,
        durationMs: Number(process.hrtime.bigint() - startedAt) / 1e6,
      };
      if (res.statusCode >= 400) {
        logger.warn(entry);
      } else {
        logger.log(entry);
      }
    });

    next();
  };
}
