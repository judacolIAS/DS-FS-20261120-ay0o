import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/api-error';
import { deriveOverallStatus } from './derive-status';

const pending = { isPending: true, isSuccess: false, error: null };
const ok = { isPending: false, isSuccess: true, error: null };
const failed = (error: unknown) => ({ isPending: false, isSuccess: false, error });
const http = (status: number) => new ApiError({ kind: 'http', title: 't', detail: 'd', status });

describe('deriveOverallStatus', () => {
  it('is checking while any probe is pending', () => {
    expect(deriveOverallStatus(pending, pending)).toBe('checking');
    expect(deriveOverallStatus(ok, pending)).toBe('checking');
  });

  it('is operational when both probes succeed', () => {
    expect(deriveOverallStatus(ok, ok)).toBe('operational');
  });

  it('is degraded when the API is alive but readiness returns 503', () => {
    expect(deriveOverallStatus(ok, failed(http(503)))).toBe('degraded');
  });

  it.each([
    ['network error', new ApiError({ kind: 'network', title: 't', detail: 'd' })],
    ['timeout', new ApiError({ kind: 'timeout', title: 't', detail: 'd' })],
    ['proxy 502', http(502)],
    ['server 500', http(500)],
  ])('is unreachable when liveness fails with %s', (_name, error) => {
    expect(deriveOverallStatus(failed(error), failed(error))).toBe('unreachable');
  });

  it('is unknown for unexpected failures', () => {
    expect(deriveOverallStatus(ok, failed(http(500)))).toBe('unknown');
    expect(deriveOverallStatus(failed(http(404)), failed(http(404)))).toBe('unknown');
    expect(deriveOverallStatus(ok, failed(new Error('boom')))).toBe('unknown');
  });
});
