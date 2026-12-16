import { CircleAlert } from 'lucide-react';
import Image from 'next/image';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { getApiError } from '@/types/api-error';

export function SectionHeading({
  title,
  description,
  action,
  illustration,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  illustration?:
    | 'doctor'
    | 'team'
    | 'appointments'
    | 'records'
    | 'medicines'
    | 'profile'
    | 'clinic';
}) {
  return (
    <div
      className={cn(
        'mb-6 flex flex-wrap items-start justify-between gap-4',
        illustration &&
          'clinic-heading relative isolate min-h-32 flex-nowrap items-center justify-start overflow-hidden rounded-2xl border p-4 shadow-sm sm:min-h-40 sm:px-6',
      )}
    >
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            {description}
          </p>
        )}
        {illustration && action && <div className="mt-3">{action}</div>}
      </div>
      {!illustration && action}
      {illustration && (
        <Image
          src={'/illustrations/' + illustration + '.svg'}
          alt=""
          width={240}
          height={156}
          className="h-auto w-[clamp(4.5rem,24vw,13rem)] shrink-0 self-center"
        />
      )}
    </div>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed bg-card p-4 sm:p-6">
      <h2 className="font-medium">{title}</h2>
      {children && (
        <div className="mt-2 text-sm leading-6 text-muted-foreground">
          {children}
        </div>
      )}
    </div>
  );
}

export function RequestProblem({
  error,
  retry,
  message,
}: {
  error?: unknown;
  retry?: () => void;
  message?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm"
    >
      <span className="flex items-center gap-2 text-destructive">
        <CircleAlert aria-hidden className="size-4 shrink-0" />
        {message ?? getApiError(error).message}
      </span>
      {retry && (
        <Button size="sm" variant="outline" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function ContentLoading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-3">
      <Skeleton className="h-9 w-48 max-w-full" />
      <Skeleton className="h-20 w-full rounded-xl" />
      <Skeleton className="h-20 w-full rounded-xl" />
    </div>
  );
}

export function MutationError({ error }: { error: unknown }) {
  return error ? <RequestProblem error={error} /> : null;
}
