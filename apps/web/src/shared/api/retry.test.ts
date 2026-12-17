import { describe, expect, it } from 'vitest';
import { ApiError } from './api-error';
import { readRetryDelay, shouldRetryRead } from './retry';

const http = (status: number) => new ApiError({ kind: 'http', title: 't', detail: 'd', status });

describe('shouldRetryRead', () => {
  it.each(['network', 'timeout'] as const)('retries %s failures', (kind) => {
    expect(shouldRetryRead(0, new ApiError({ kind, title: 't', detail: 'd' }))).toBe(true);
  });

  it.each([408, 429, 502, 503, 504])('retries transient HTTP %i', (status) => {
    expect(shouldRetryRead(0, http(status))).toBe(true);
  });

  it.each([400, 401, 403, 404, 409, 422, 500])('does not retry HTTP %i', (status) => {
    expect(shouldRetryRead(0, http(status))).toBe(false);
  });

  it('does not retry malformed responses or unknown errors', () => {
    expect(
      shouldRetryRead(0, new ApiError({ kind: 'invalid-response', title: 't', detail: 'd' })),
    ).toBe(false);
    expect(shouldRetryRead(0, new Error('boom'))).toBe(false);
  });

  it('stops after two retries', () => {
    expect(shouldRetryRead(1, http(503))).toBe(true);
    expect(shouldRetryRead(2, http(503))).toBe(false);
  });
});

describe('readRetryDelay', () => {
  it('backs off exponentially and caps at 4s', () => {
    expect([0, 1, 2, 3, 10].map(readRetryDelay)).toEqual([1000, 2000, 4000, 4000, 4000]);
  });
});
