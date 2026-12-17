import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <section className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-10 text-center">
      <h2 className="text-lg font-medium">{title}</h2>
      {description !== undefined && (
        <p className="text-muted-foreground max-w-prose">{description}</p>
      )}
      {action}
    </section>
  );
}
