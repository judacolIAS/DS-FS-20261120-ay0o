import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { LoadingState } from './loading-state';

interface QueryStateProps<T> {
  query: Pick<UseQueryResult<T>, 'data' | 'error' | 'isPending' | 'isFetching' | 'refetch'>;
  loadingLabel?: string;
  /** When provided and true for the data, `empty` is rendered instead of children. */
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
}

/** The loading → error → empty → success convention for any query-backed view. */
export function QueryState<T>({
  query,
  loadingLabel,
  isEmpty,
  empty = <EmptyState title="Nothing here yet" />,
  children,
}: QueryStateProps<T>) {
  if (query.isPending) {
    return <LoadingState label={loadingLabel} />;
  }
  if (query.data === undefined) {
    return (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  }
  if (isEmpty?.(query.data)) {
    return <>{empty}</>;
  }
  return <>{children(query.data)}</>;
}
