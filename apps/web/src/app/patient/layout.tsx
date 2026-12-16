import { privateRobots } from '@/lib/site-metadata';
import type { ReactNode } from 'react';
import { DashboardShell } from '@/components/layouts/dashboard-shell';

export const metadata = { robots: privateRobots };

export default function Layout({ children }: { children: ReactNode }) {
  return <DashboardShell role="PATIENT">{children}</DashboardShell>;
}
