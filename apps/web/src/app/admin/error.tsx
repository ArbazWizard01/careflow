'use client';

import { RequestProblem } from '@/components/shared/feedback';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <RequestProblem
      message="This dashboard page could not load."
      retry={reset}
    />
  );
}
