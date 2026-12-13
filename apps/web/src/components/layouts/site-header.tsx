import { APP_NAME } from '@careflow/shared';
import { HeartPulse } from 'lucide-react';
import Link from 'next/link';

import { ThemeMenu } from '@/components/shared/theme-menu';

export function SiteHeader() {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex min-h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 font-semibold tracking-tight"
        >
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <HeartPulse aria-hidden className="size-4" />
          </span>
          {APP_NAME}
        </Link>
        <ThemeMenu />
      </div>
    </header>
  );
}
