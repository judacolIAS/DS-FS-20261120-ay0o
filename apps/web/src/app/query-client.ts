import { QueryClient } from '@tanstack/react-query';
import { readRetryDelay, shouldRetryRead } from '@/shared/api/retry';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetryRead,
        retryDelay: readRetryDelay,
      },
      // Unsafe operations must never be replayed automatically.
      mutations: { retry: false },
    },
  });
}
