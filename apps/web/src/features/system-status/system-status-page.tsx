import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, CircleX, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { isApiError } from '@/shared/api/api-error';
import { ErrorState } from '@/shared/components/error-state';
import { PageHeader } from '@/shared/components/page-header';
import { deriveOverallStatus, type OverallStatus } from './derive-status';
import { systemStatusKeys, useLiveness, useReadiness } from './queries';

const SUMMARY: Record<OverallStatus, { icon: ReactNode; text: string }> = {
  checking: {
    icon: <LoaderCircle aria-hidden="true" className="animate-spin" />,
    text: 'Checking system status…',
  },
  operational: { icon: <CircleCheck aria-hidden="true" />, text: 'All systems operational.' },
  degraded: {
    icon: <TriangleAlert aria-hidden="true" />,
    text: 'The API is running but not ready: the database is unavailable.',
  },
  unreachable: { icon: <CircleX aria-hidden="true" />, text: 'The API cannot be reached.' },
  unknown: {
    icon: <TriangleAlert aria-hidden="true" />,
    text: 'The system returned an unexpected response.',
  },
};

interface ProbeCardProps {
  title: string;
  description: string;
  probe: { isPending: boolean; isSuccess: boolean; error: unknown };
  okLabel: string;
  failLabel: string;
}

function ProbeCard({ title, description, probe, okLabel, failLabel }: ProbeCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {probe.isPending ? (
          <Badge variant="secondary">Checking…</Badge>
        ) : probe.isSuccess ? (
          <Badge variant="secondary">
            <CircleCheck aria-hidden="true" /> {okLabel}
          </Badge>
        ) : (
          <>
            {/* Outline + destructive border: the tinted destructive variant fails 4.5:1 contrast at this size. */}
            <Badge variant="outline" className="border-destructive">
              <CircleX aria-hidden="true" /> {failLabel}
            </Badge>
            {isApiError(probe.error) && probe.error.requestId !== undefined && (
              <p className="text-muted-foreground text-xs">
                Reference: <code>{probe.error.requestId}</code>
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function SystemStatusPage() {
  const liveness = useLiveness();
  const readiness = useReadiness();
  const queryClient = useQueryClient();
  const isFetching = useIsFetching({ queryKey: systemStatusKeys.all }) > 0;

  const overall = deriveOverallStatus(liveness, readiness);
  const summary = SUMMARY[overall];
  const checkedAt = Math.max(
    liveness.dataUpdatedAt,
    liveness.errorUpdatedAt,
    readiness.dataUpdatedAt,
    readiness.errorUpdatedAt,
  );
  const unexpected = overall === 'unknown' ? (liveness.error ?? readiness.error) : undefined;

  return (
    <>
      <PageHeader
        title="System status"
        description="Live results from the API health endpoints."
        actions={
          <Button
            variant="outline"
            disabled={isFetching}
            onClick={() => void queryClient.refetchQueries({ queryKey: systemStatusKeys.all })}
          >
            <RefreshCw aria-hidden="true" className={isFetching ? 'animate-spin' : undefined} />
            {isFetching ? 'Checking…' : 'Check again'}
          </Button>
        }
      />

      {/* Polite live region: result changes are announced without stealing focus. */}
      <p role="status" className="mb-6 flex items-center gap-2 text-lg font-medium [&_svg]:size-5">
        {summary.icon}
        <span>{summary.text}</span>
      </p>

      {unexpected !== undefined && (
        <div className="mb-6">
          <ErrorState error={unexpected} />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <ProbeCard
          title="API"
          description="Liveness: the server process responds."
          probe={liveness}
          okLabel="Running"
          failLabel="Not responding"
        />
        <ProbeCard
          title="Database"
          description="Readiness: the API can query PostgreSQL."
          probe={readiness}
          okLabel="Ready"
          failLabel="Not ready"
        />
      </div>

      <p className="text-muted-foreground mt-6 text-sm">
        {checkedAt > 0 && <>Last checked at {new Date(checkedAt).toLocaleTimeString()}. </>}
        {import.meta.env.DEV && (
          <a
            className="underline underline-offset-4"
            href="/api/docs"
            target="_blank"
            rel="noopener noreferrer"
          >
            API documentation (development only)
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </p>
    </>
  );
}
