import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { isApiError } from '@/shared/api/api-error';

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  retryLabel?: string;
  isRetrying?: boolean;
}

function describe(error: unknown): { title: string; description: string; requestId?: string } {
  if (!isApiError(error)) {
    // Unknown errors may carry internals; show nothing from them.
    return { title: 'Something went wrong', description: 'An unexpected error occurred.' };
  }
  const requestId = error.requestId;
  switch (error.kind) {
    case 'network':
      return {
        title: 'Cannot reach the server',
        description: 'Check your connection and that the API is running, then try again.',
      };
    case 'timeout':
      return { title: 'The server took too long to respond', description: 'Please try again.' };
    case 'invalid-response':
      return { title: 'Unexpected server response', description: error.message, requestId };
    case 'http':
      return { title: error.title, description: error.message, requestId };
  }
}

/** Backend `detail` text is sanitized server-side, so it is safe to show. */
export function ErrorState({
  error,
  onRetry,
  retryLabel = 'Try again',
  isRetrying,
}: ErrorStateProps) {
  const { title, description, requestId } = describe(error);
  return (
    <Alert variant="destructive">
      <TriangleAlert aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{description}</p>
        {requestId !== undefined && (
          <p className="mt-1 text-xs">
            Reference: <code>{requestId}</code>
          </p>
        )}
        {onRetry !== undefined && (
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={onRetry}
            disabled={isRetrying}
          >
            {isRetrying ? 'Retrying…' : retryLabel}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
