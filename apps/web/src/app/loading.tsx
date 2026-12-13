import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <main
      aria-busy="true"
      className="mx-auto max-w-5xl px-5 py-16 sm:px-8 sm:py-24"
    >
      <p role="status" className="sr-only">
        Loading CareFlow
      </p>
      <Skeleton className="h-12 w-64 max-w-full" />
      <Skeleton className="mt-4 h-6 w-96 max-w-full" />
    </main>
  );
}
