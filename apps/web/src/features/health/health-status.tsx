'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowRight, Check, CircleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getHealth } from '@/services/health';
import { getApiError } from '@/types/api-error';

export function HealthStatus() {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => getHealth(signal),
    enabled: false,
    retry: false,
  });

  return (
    <section className="mt-8 rounded-xl border bg-card px-5 py-4 shadow-xs sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Activity className="size-5 text-primary" aria-hidden />
          <h2 className="text-sm font-semibold">API connection</h2>
        </div>
        <Button
          variant="outline"
          disabled={isFetching}
          onClick={() => {
            void refetch();
          }}
        >
          {isFetching ? 'Checking…' : 'Check status'}
          <ArrowRight aria-hidden />
        </Button>
      </div>
      <div aria-live="polite" aria-busy={isFetching}>
        {isFetching && <Skeleton className="mt-3 h-4 w-36" />}
        {!isFetching && error && (
          <p className="mt-3 flex items-center gap-2 text-sm text-destructive">
            <CircleAlert className="size-4" aria-hidden />
            {getApiError(error).message}
          </p>
        )}
        {!isFetching && !error && data && (
          <p className="mt-3 flex items-center gap-2 text-sm text-primary">
            <Check className="size-4" aria-hidden />
            {data.name} API is online.
          </p>
        )}
      </div>
    </section>
  );
}
