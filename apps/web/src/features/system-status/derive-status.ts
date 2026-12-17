import { isApiError } from '@/shared/api/api-error';

export type OverallStatus = 'checking' | 'operational' | 'degraded' | 'unreachable' | 'unknown';

interface ProbeState {
  isPending: boolean;
  isSuccess: boolean;
  error: unknown;
}

/**
 * The liveness endpoint has no dependencies, so if it fails with a transport
 * problem or any 5xx (including 502/504 from a proxy in front of a dead API),
 * the API process is effectively unreachable.
 */
function isUnreachable(error: unknown): boolean {
  if (!isApiError(error)) {
    return false;
  }
  return (
    error.kind === 'network' ||
    error.kind === 'timeout' ||
    (error.kind === 'http' && error.status !== undefined && error.status >= 500)
  );
}

/** Combines the two probes into one human-meaningful state. */
export function deriveOverallStatus(liveness: ProbeState, readiness: ProbeState): OverallStatus {
  if (liveness.isPending || readiness.isPending) {
    return 'checking';
  }
  if (liveness.isSuccess && readiness.isSuccess) {
    return 'operational';
  }
  if (!liveness.isSuccess && isUnreachable(liveness.error)) {
    return 'unreachable';
  }
  if (liveness.isSuccess && isApiError(readiness.error) && readiness.error.status === 503) {
    return 'degraded';
  }
  return 'unknown';
}
