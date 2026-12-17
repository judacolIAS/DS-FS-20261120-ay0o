import { useRouteError } from 'react-router-dom';
import { ErrorState } from '@/shared/components/error-state';
import { PageHeader } from '@/shared/components/page-header';

export function RouteError() {
  const error = useRouteError();
  console.error('Route error', error);
  return (
    <>
      <PageHeader title="Something went wrong" />
      <ErrorState
        error={error}
        onRetry={() => window.location.reload()}
        retryLabel="Reload the page"
      />
    </>
  );
}
