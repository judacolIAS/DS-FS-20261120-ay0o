import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { json, urlencoded, type ErrorRequestHandler, type RequestHandler } from 'express';

export const BODY_LIMIT = '100kb';

/**
 * Registered before Nest initialises, which makes Nest skip its own JSON
 * parser. Owning it lets us replace parser errors (whose messages can echo
 * fragments of the request body) with fixed, safe messages.
 */
export const jsonBodyParser: RequestHandler = json({ limit: BODY_LIMIT });

/** Same reasoning for urlencoded bodies, otherwise oversized forms surface as a generic 500. */
export const urlencodedBodyParser: RequestHandler = urlencoded({
  extended: false,
  limit: BODY_LIMIT,
});

function errorType(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'type' in error
    ? String(error.type)
    : undefined;
}

export const jsonBodyErrorMapper: ErrorRequestHandler = (error, _req, _res, next) => {
  switch (errorType(error)) {
    case 'entity.parse.failed':
      return next(new BadRequestException('Malformed request body.'));
    case 'entity.too.large':
      return next(new PayloadTooLargeException('Request body is too large.'));
    case 'charset.unsupported':
    case 'encoding.unsupported':
      return next(new BadRequestException('Unsupported request encoding.'));
    default:
      return next(error);
  }
};
