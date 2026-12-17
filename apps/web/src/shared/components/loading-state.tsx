import { Skeleton } from '@/components/ui/skeleton';

interface LoadingStateProps {
  /** Announced to screen readers; visual skeleton is decorative. */
  label?: string;
  rows?: number;
}

export function LoadingState({ label = 'Loading…', rows = 3 }: LoadingStateProps) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-3">
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton key={index} className="h-6 w-full" />
        ))}
      </div>
    </div>
  );
}
