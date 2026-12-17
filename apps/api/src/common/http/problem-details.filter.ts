import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { getRequestId } from './request-context.middleware';

export interface ValidationIssue {
  field: string;
  messages: string[];
}

/** RFC 9457-inspired error body (`application/problem+json`). */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId?: string;
  errors?: ValidationIssue[];
}

const GENERIC_SERVER_DETAIL = 'The server could not complete the request.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidationIssues(value: unknown): value is ValidationIssue[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) => isRecord(item) && typeof item.field === 'string' && Array.isArray(item.messages),
    )
  );
}

function titleFor(status: number): string {
  const name = HttpStatus[status];
  return name === undefined
    ? 'Error'
    : name
        .toLowerCase()
        .split('_')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

interface Resolved {
  status: number;
  detail: string;
  errors?: ValidationIssue[];
}

function resolve(exception: unknown): Resolved {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    if (status >= 500) {
      return { status, detail: GENERIC_SERVER_DETAIL };
    }
    const body = exception.getResponse();
    if (typeof body === 'string') {
      return { status, detail: body };
    }
    const message = isRecord(body) ? body.message : undefined;
    const detail = typeof message === 'string' ? message : titleFor(status);
    const errors = isRecord(body) && isValidationIssues(body.errors) ? body.errors : undefined;
    return errors ? { status, detail, errors } : { status, detail };
  }
  return { status: HttpStatus.INTERNAL_SERVER_ERROR, detail: GENERIC_SERVER_DETAIL };
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const { status, detail, errors } = resolve(exception);
    const requestId = getRequestId(res);

    if (status >= 500) {
      // Full details go to the log only, never to the client.
      this.logger.error(
        {
          msg: 'unhandled exception',
          requestId,
          errorName: exception instanceof Error ? exception.name : typeof exception,
          errorMessage: exception instanceof Error ? exception.message : undefined,
        },
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    const problem: ProblemDetails = {
      type: 'about:blank',
      title: titleFor(status),
      status,
      detail,
      instance: req.originalUrl.split('?')[0] ?? req.url,
      ...(requestId !== undefined && { requestId }),
      ...(errors !== undefined && { errors }),
    };

    if (res.headersSent) {
      return;
    }
    res.status(status).type('application/problem+json').json(problem);
  }
}
