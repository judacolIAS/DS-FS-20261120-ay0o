import { ApiError } from './api-error';

const MAX_READ_RETRIES = 2;
const RETRYABLE_STATUS = new Set([408, 429, 502, 503, 504]);

/**
 * Reads are idempotent, so transient failures (network, timeout, gateway or
 * overload statuses) are retried a few times. Other 4xx and malformed
 * responses will not succeed on retry. Mutations are never retried.
 */
export function shouldRetryRead(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_READ_RETRIES || !(error instanceof ApiError)) {
    return false;
  }
  switch (error.kind) {
    case 'network':
    case 'timeout':
      return true;
    case 'http':
      return error.status !== undefined && RETRYABLE_STATUS.has(error.status);
    case 'invalid-response':
      return false;
  }
}

/** Exponential backoff: 1s, 2s, capped at 4s. */
export function readRetryDelay(attemptIndex: number): number {
  return Math.min(1_000 * 2 ** attemptIndex, 4_000);
}
