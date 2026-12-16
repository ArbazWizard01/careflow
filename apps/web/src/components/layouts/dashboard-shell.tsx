'use client';

import type { SessionUser, UserRole } from '@careflow/shared';
import {
  Activity,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  HeartPulse,
  HeartHandshake,
  House,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  Search,
  Stethoscope,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { ContentLoading, RequestProblem } from '@/components/shared/feedback';
import { ThemeMenu } from '@/components/shared/theme-menu';
import { useAuth } from '@/features/auth/auth-provider';
import { ROLE_HOME } from '@/features/auth/role-path';
import { cn } from '@/lib/utils';
import { avatarSource } from '@/lib/api-client';
import { getApiError } from '@/types/api-error';
import { CareAssistWidgetContext } from '@/features/care-assist/widget-context';

const AssistWidget = dynamic(() =>
  import('@/features/care-assist/assist-page').then(
    ({ AssistPage }) => AssistPage,
  ),
);

type NavItem = { label: string; path?: string; icon: LucideIcon };
const NAV: Record<UserRole, NavItem[]> = {
  PATIENT: [
    { label: 'Overview', path: '/patient', icon: House },
    { label: 'Find doctors', path: '/patient/doctors', icon: Search },
    {
      label: 'Appointments',
      path: '/patient/appointments',
      icon: CalendarDays,
    },
    { label: 'Medical history', path: '/patient/history', icon: ClipboardList },
    { label: 'Prescriptions', path: '/patient/prescriptions', icon: Pill },
    { label: 'CareAssist', path: '/patient/care-assist', icon: HeartHandshake },
    { label: 'Profile', path: '/patient/profile', icon: User },
  ],
  DOCTOR: [
    { label: 'Overview', path: '/doctor', icon: House },
    { label: 'Appointments', path: '/doctor/appointments', icon: CalendarDays },
    { label: 'Schedule', path: '/doctor/schedule', icon: CalendarDays },
    { label: 'Patients', path: '/doctor/patients', icon: Users },
    { label: 'Profile', path: '/doctor/profile', icon: User },
  ],
  ADMIN: [
    { label: 'Overview', path: '/admin', icon: House },
    { label: 'Doctors', path: '/admin/doctors', icon: Stethoscope },
    { label: 'Patients', icon: Users },
    { label: 'Appointments', path: '/admin/appointments', icon: CalendarDays },
    {
      label: 'Specializations',
      path: '/admin/specializations',
      icon: LayoutGrid,
    },
    { label: 'Analytics', path: '/admin/analytics', icon: Activity },
  ],
};
const ROLE_LABEL = { PATIENT: 'Patient', DOCTOR: 'Doctor', ADMIN: 'Admin' };

function activePath(pathname: string, path: string, home: string) {
  return (
    pathname === path || (path !== home && pathname.startsWith(path + '/'))
  );
}

export function AccountAvatar({
  name,
  avatarUrl,
}: Pick<SessionUser, 'name' | 'avatarUrl'>) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join('') || 'CF';
  const src = avatarSource(avatarUrl);
  return (
    <Avatar>
      <AvatarImage src={src} alt="" referrerPolicy="no-referrer" />
      <AvatarFallback className="bg-secondary text-xs font-semibold text-primary">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}

function Brand({ compact = false, href }: { compact?: boolean; href: string }) {
  return (
    <Link
      href={href}
      aria-label="CareFlow overview"
      className={cn(
        'flex items-center gap-2.5 font-semibold tracking-tight',
        compact && 'justify-center',
      )}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
        <HeartPulse className="size-4" aria-hidden />
      </span>
      {!compact && 'CareFlow'}
    </Link>
  );
}

function Navigation({
  role,
  pathname,
  compact = false,
  onNavigate,
}: {
  role: UserRole;
  pathname: string;
  compact?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label={ROLE_LABEL[role] + ' navigation'} className="space-y-1">
      {NAV[role].map(({ path, label, icon: Icon }) => {
        const active = path && activePath(pathname, path, ROLE_HOME[role]);
        const style = cn(
          'flex min-h-10 items-center gap-2.5 rounded-md px-2.5 py-2 text-sm',
          compact && 'justify-center px-0',
        );
        return path ? (
          <Link
            key={label}
            href={path}
            title={compact ? label : undefined}
            aria-current={active ? 'page' : undefined}
            onClick={onNavigate}
            className={cn(
              style,
              active
                ? 'bg-secondary font-semibold text-primary ring-1 ring-inset ring-brand/20'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {compact ? <span className="sr-only">{label}</span> : label}
          </Link>
        ) : (
          <span
            key={label}
            aria-disabled="true"
            title={label + ' is planned for a future phase'}
            className={cn(style, 'text-muted-foreground/75')}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {compact ? (
              <span className="sr-only">{label} · Planned</span>
            ) : (
              <>
                <span>{label}</span>
                <span className="ml-auto text-[10px]">Planned</span>
              </>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function DashboardShell({
  role,
  children,
}: {
  role: UserRole;
  children: ReactNode;
}) {
  const { session, signOut, retry } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [compact, setCompact] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [assistOpen, setAssistOpen] = useState(false);
  const assistPage = pathname === '/patient/care-assist';

  useEffect(() => {
    if (session.status === 'guest') router.replace('/login');
    else if (session.status === 'authenticated' && session.user.role !== role)
      router.replace(ROLE_HOME[session.user.role]);
  }, [role, router, session]);

  async function logout() {
    setLoggingOut(true);
    try {
      await signOut();
      toast.success('Signed out');
      router.replace('/login');
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setLoggingOut(false);
    }
  }

  if (session.status === 'unavailable') {
    return (
      <main className="mx-auto max-w-lg p-6 pt-20">
        <RequestProblem
          message="We could not restore your session. Check the API connection and retry."
          retry={() => {
            void retry();
          }}
        />
      </main>
    );
  }
  if (session.status !== 'authenticated' || session.user.role !== role) {
    return (
      <main className="mx-auto max-w-4xl p-6 pt-16">
        <ContentLoading />
      </main>
    );
  }

  const { user } = session;
  const active = NAV[role].find(
    ({ path }) => path && activePath(pathname, path, ROLE_HOME[role]),
  );
  const nested = active?.path && pathname !== active.path;

  return (
    <CareAssistWidgetContext.Provider value={() => setAssistOpen(true)}>
      <div
        className={cn(
          assistPage
            ? 'grid h-(--chat-viewport-height) overflow-hidden print:block'
            : 'min-h-dvh md:grid print:block',
          compact
            ? 'md:grid-cols-[4.25rem_minmax(0,1fr)]'
            : 'md:grid-cols-[14rem_minmax(0,1fr)]',
        )}
      >
        <aside className="sticky top-0 hidden h-dvh print:hidden flex-col overflow-y-auto border-r bg-card px-3 py-5 md:flex">
          <div className="mb-8 px-1">
            <Brand compact={compact} href={ROLE_HOME[role]} />
          </div>
          <Navigation role={role} pathname={pathname} compact={compact} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-auto self-start"
            onClick={() => setCompact(!compact)}
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {compact ? (
              <PanelLeftOpen aria-hidden />
            ) : (
              <>
                <PanelLeftClose aria-hidden /> Collapse
              </>
            )}
          </Button>
        </aside>
        <div
          className={cn(
            'min-w-0',
            assistPage && 'flex h-full min-h-0 flex-col overflow-hidden',
          )}
        >
          <header className="sticky top-0 z-20 flex print:hidden min-h-16 items-center justify-between gap-3 border-b bg-card px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild>
                  <Button
                    className="md:hidden"
                    variant="outline"
                    size="icon"
                    aria-label="Open navigation"
                  >
                    <Menu aria-hidden />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-72 px-4 pt-6">
                  <SheetTitle className="sr-only">
                    Dashboard navigation
                  </SheetTitle>
                  <SheetDescription className="sr-only">
                    Navigate {ROLE_LABEL[role]} dashboard pages
                  </SheetDescription>
                  <Brand href={ROLE_HOME[role]} />
                  <Navigation
                    role={role}
                    pathname={pathname}
                    onNavigate={() => setMobileOpen(false)}
                  />
                </SheetContent>
              </Sheet>
              <nav
                aria-label="Breadcrumb"
                className="flex min-w-0 items-center gap-1.5 text-sm"
              >
                <Link
                  href={ROLE_HOME[role]}
                  className="shrink-0 text-muted-foreground hover:text-foreground"
                >
                  {ROLE_LABEL[role]}
                </Link>
                <ChevronRight
                  className="size-3 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                {nested && active?.path ? (
                  <Link
                    href={active.path}
                    className="truncate text-muted-foreground"
                  >
                    {active.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="truncate font-medium">
                    {active?.label ?? 'Overview'}
                  </span>
                )}
                {nested && (
                  <>
                    <ChevronRight
                      className="hidden size-3 shrink-0 text-muted-foreground sm:block"
                      aria-hidden
                    />
                    <span
                      aria-current="page"
                      className="hidden truncate sm:block"
                    >
                      Details
                    </span>
                  </>
                )}
              </nav>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeMenu />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    aria-label="Account menu"
                    className="gap-2 px-1 sm:px-2"
                  >
                    <AccountAvatar {...user} />
                    <ChevronDown
                      className="hidden size-3 sm:block"
                      aria-hidden
                    />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="truncate">{user.name}</div>
                    <div className="truncate text-xs font-normal text-muted-foreground">
                      {user.email}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href={ROLE_HOME[role] + '/profile'}>
                      <User /> Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={loggingOut}
                    onSelect={() => {
                      void logout();
                    }}
                  >
                    <LogOut /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main
            className={cn(
              'mx-auto w-full max-w-6xl px-4 py-6 print:max-w-none print:p-0 sm:px-6 lg:px-8',
              assistPage && 'flex min-h-0 flex-1 flex-col overflow-hidden py-3',
            )}
          >
            {children}
          </main>
        </div>
        {role === 'PATIENT' && !assistPage && !assistOpen && (
          <Button
            className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 h-11 gap-2 rounded-full px-4 shadow-lg print:hidden"
            onClick={() => setAssistOpen(true)}
            aria-label="Open CareAssist"
          >
            <HeartHandshake aria-hidden />{' '}
            <span className="hidden sm:inline">CareAssist</span>
          </Button>
        )}
        {role === 'PATIENT' && assistOpen && !assistPage && (
          <AssistWidget
            compact
            onClose={() => setAssistOpen(false)}
            onMinimize={() => setAssistOpen(false)}
          />
        )}
      </div>
    </CareAssistWidgetContext.Provider>
  );
}
