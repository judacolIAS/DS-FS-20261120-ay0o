import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/shared/api/client';
import { livenessSchema, readinessSchema } from './schemas';

export const systemStatusKeys = {
  all: ['system-status'] as const,
  liveness: () => [...systemStatusKeys.all, 'liveness'] as const,
  readiness: () => [...systemStatusKeys.all, 'readiness'] as const,
};

// A health probe must report the current truth: always refetch on mount and
// do not retry (a 503 is an answer, not a transient failure to hide).
const probeOptions = { staleTime: 0, retry: false } as const;

export function useLiveness() {
  return useQuery({
    queryKey: systemStatusKeys.liveness(),
    queryFn: ({ signal }) => apiGet('/health/live', livenessSchema, { signal }),
    ...probeOptions,
  });
}

export function useReadiness() {
  return useQuery({
    queryKey: systemStatusKeys.readiness(),
    queryFn: ({ signal }) => apiGet('/health/ready', readinessSchema, { signal }),
    ...probeOptions,
  });
}
