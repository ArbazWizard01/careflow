'use client';

import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-5xl px-5 py-16 sm:px-8">
      <h1 className="text-2xl font-semibold">This page could not load</h1>
      <Button className="mt-5" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
