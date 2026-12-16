'use client';

import type { AppointmentView, UserRole } from '@careflow/shared';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarDays,
  ClipboardList,
  HeartHandshake,
  Pill,
  Stethoscope,
  Users,
} from 'lucide-react';
import Link from 'next/link';

import {
  ContentLoading,
  EmptyState,
  RequestProblem,
  SectionHeading,
} from '@/components/shared/feedback';
import { Button } from '@/components/ui/button';
import { AccountAvatar } from '@/components/layouts/dashboard-shell';
import { clinicDay } from '@/components/shared/clinic-fields';
import {
  AppointmentBadge,
  AppointmentRows,
  appointmentTime,
  STATUS_LABEL,
  STATUS_TONE,
} from '@/features/appointments/appointment-list';
import { useAuth } from '@/features/auth/auth-provider';
import { ROLE_HOME } from '@/features/auth/role-path';
import { useCareAssistWidget } from '@/features/care-assist/widget-context';
import { CLINICAL_KEYS, clinicalApi } from '@/services/clinical';

const labels = {
  upcoming: 'Upcoming appointments',
  activeConsultations: 'In consultation',
  completed: 'Completed consultations',
  prescriptions: 'Prescriptions',
  today: 'Today’s appointments',
  pending: 'Pending appointments',
  patients: 'Total patients',
  doctors: 'Active doctors',
  total: 'Total appointments',
  cancelled: 'Cancellations',
} as const;
const icons = {
  upcoming: CalendarDays,
  activeConsultations: Stethoscope,
  completed: ClipboardList,
  prescriptions: Pill,
  today: CalendarDays,
  pending: CalendarDays,
  patients: Users,
  doctors: Stethoscope,
  total: ClipboardList,
  cancelled: CalendarDays,
};

function Counts({ role }: { role: UserRole }) {
  const query = useQuery({
    queryKey: [...CLINICAL_KEYS.counts, role],
    queryFn: ({ signal }) => clinicalApi.counts(signal),
    refetchInterval: 30_000,
  });
  if (query.isPending) return <ContentLoading />;
  if (query.isError)
    return (
      <RequestProblem error={query.error} retry={() => void query.refetch()} />
    );
  const { role: current, ...counts } = query.data;
  if (current !== role)
    return (
      <RequestProblem
        message="Clinic counts are unavailable for this role."
        retry={() => void query.refetch()}
      />
    );
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]">
      {(Object.entries(counts) as [keyof typeof labels, number][]).map(
        ([name, value]) => {
          const Icon = icons[name];
          return (
            <div
              key={name}
              className="flex min-w-0 flex-col justify-between rounded-xl border bg-card p-3 shadow-sm last:odd:col-span-2 sm:p-4 sm:last:odd:col-span-1"
            >
              <dt className="flex items-start gap-2 text-xs leading-5 text-muted-foreground sm:text-sm">
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-secondary text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span>
                  {name === 'completed' && role === 'ADMIN'
                    ? 'Completed appointments'
                    : labels[name]}
                </span>
              </dt>
              <dd className="mt-3 text-2xl font-semibold tabular-nums tracking-tight">
                {value}
              </dd>
            </div>
          );
        },
      )}
    </dl>
  );
}

function AppointmentSection({
  role,
  view,
  title,
  hideEmpty = false,
}: {
  role: UserRole;
  view: AppointmentView;
  title: string;
  hideEmpty?: boolean;
}) {
  const query = useQuery({
    queryKey: [...CLINICAL_KEYS.appointments, 'dashboard', role, view],
    queryFn: ({ signal }) =>
      clinicalApi.appointments({ view, limit: 5 }, role === 'ADMIN', signal),
    refetchInterval: 30_000,
  });
  if (hideEmpty && query.isSuccess && !query.data.items.length) return null;
  return (
    <section className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        <Button asChild size="sm" variant="ghost">
          <Link href={ROLE_HOME[role] + '/appointments'}>
            Appointments <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
      {query.isPending ? (
        <ContentLoading />
      ) : query.isError ? (
        <RequestProblem
          error={query.error}
          retry={() => void query.refetch()}
        />
      ) : query.data.items.length ? (
        <AppointmentRows items={query.data.items} role={role} />
      ) : (
        <EmptyState title="No appointments to show" />
      )}
    </section>
  );
}
function PatientAppointments() {
  const confirmed = useQuery({
    refetchInterval: 30_000,
    queryKey: [...CLINICAL_KEYS.appointments, 'dashboard', 'patient-confirmed'],
    queryFn: ({ signal }) =>
      clinicalApi.appointments(
        { view: 'upcoming', status: 'CONFIRMED', limit: 1 },
        false,
        signal,
      ),
  });
  const upcoming = useQuery({
    refetchInterval: 30_000,
    queryKey: [...CLINICAL_KEYS.appointments, 'dashboard', 'patient-upcoming'],
    queryFn: ({ signal }) =>
      clinicalApi.appointments({ view: 'upcoming', limit: 6 }, false, signal),
  });
  const next = confirmed.data?.items[0];
  const remaining =
    upcoming.data?.items.filter(({ id }) => id !== next?.id) ?? [];
  const isToday = (item: NonNullable<typeof next>) =>
    clinicDay(item.timezone, new Date(item.startAt)) ===
    clinicDay(item.timezone);
  const today = remaining.filter(isToday);
  const later = remaining.filter((item) => !isToday(item));

  return (
    <div className="grid min-w-0 items-start gap-4 xl:col-span-2 xl:grid-cols-[.9fr_1.1fr]">
      <section className="min-w-0 rounded-xl border border-brand/30 bg-secondary/50 p-4 sm:p-5">
        <h2 className="font-semibold tracking-tight">Next appointment</h2>
        {confirmed.isPending ? (
          <div className="mt-3">
            <ContentLoading />
          </div>
        ) : confirmed.isError ? (
          <div className="mt-3">
            <RequestProblem
              error={confirmed.error}
              retry={() => void confirmed.refetch()}
            />
          </div>
        ) : next ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <AccountAvatar {...next.doctor} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold wrap-break-word">
                {next.doctor.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {next.doctor.specialization}
              </p>
              <p className="mt-1 text-sm">{appointmentTime(next)}</p>
              <p className="text-xs text-muted-foreground">
                Clinic time · {next.timezone}
              </p>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <AppointmentBadge
                status={next.status}
                consultationStartedAt={next.consultationStartedAt}
              />
              <Button size="sm" variant="outline" asChild>
                <Link href={'/patient/appointments/' + next.id}>
                  View details
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-muted-foreground">
              No confirmed upcoming visits.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href="/patient/doctors">Find a doctor</Link>
            </Button>
          </div>
        )}
      </section>
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold tracking-tight">Upcoming</h2>
          <Button asChild size="sm" variant="ghost">
            <Link href="/patient/appointments">
              All appointments <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
        {upcoming.isPending ? (
          <ContentLoading />
        ) : upcoming.isError ? (
          <RequestProblem
            error={upcoming.error}
            retry={() => void upcoming.refetch()}
          />
        ) : remaining.length ? (
          <>
            {!!today.length && (
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-muted-foreground">
                  Later today
                </h3>
                <AppointmentRows items={today} role="PATIENT" />
              </div>
            )}
            {!!later.length && (
              <div className="space-y-1">
                {!!today.length && (
                  <h3 className="text-xs font-semibold text-muted-foreground">
                    Upcoming days
                  </h3>
                )}
                <AppointmentRows items={later} role="PATIENT" />
              </div>
            )}
          </>
        ) : (
          <p className="rounded-lg border bg-card p-3 text-sm text-muted-foreground">
            {next
              ? 'No other upcoming visits.'
              : 'You have no scheduled visits.'}
          </p>
        )}
      </section>
    </div>
  );
}

function MedicalActivity() {
  const query = useQuery({
    queryKey: [...CLINICAL_KEYS.history, 'dashboard'],
    queryFn: ({ signal }) => clinicalApi.history({ limit: 3 }, signal),
  });
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold tracking-tight">
          Recent medical activity
        </h2>
        <Button asChild size="sm" variant="ghost">
          <Link href="/patient/history">
            Medical history <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
      {query.isPending ? (
        <ContentLoading />
      ) : query.isError ? (
        <RequestProblem
          error={query.error}
          retry={() => void query.refetch()}
        />
      ) : query.data.items.length ? (
        <AppointmentRows
          items={query.data.items.map(({ appointment }) => appointment)}
          role="PATIENT"
        />
      ) : (
        <EmptyState title="No clinical records yet">
          Completed consultations and prescriptions will appear here.
        </EmptyState>
      )}
    </section>
  );
}

export function AppointmentDistribution() {
  const query = useQuery({
    queryKey: [...CLINICAL_KEYS.counts, 'status-distribution'],
    queryFn: ({ signal }) => clinicalApi.statusDistribution(signal),
  });
  const total = query.data?.reduce((sum, { count }) => sum + count, 0) ?? 0;
  return (
    <section className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="mb-4 font-semibold tracking-tight">
        Appointment status distribution
      </h2>
      {query.isPending ? (
        <ContentLoading />
      ) : query.isError ? (
        <RequestProblem
          error={query.error}
          retry={() => void query.refetch()}
        />
      ) : total === 0 ? (
        <EmptyState title="No appointments yet" />
      ) : (
        <div className="space-y-3">
          {query.data.map(({ status, count }) => (
            <div key={status} className="space-y-1.5">
              <div className="flex justify-between gap-3 text-sm">
                <span>{STATUS_LABEL[status]}</span>
                <span className="font-semibold tabular-nums">{count}</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
                role="meter"
                aria-label={STATUS_LABEL[status]}
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={count}
              >
                <div
                  className={'h-full rounded-full ' + STATUS_TONE[status]}
                  style={{ width: (count / total) * 100 + '%' }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const patientLinks = [
  {
    path: '/patient/doctors',
    label: 'Find and book a doctor',
    icon: Stethoscope,
  },
  { path: '/patient/prescriptions', label: 'Prescriptions', icon: Pill },
  { path: '/patient/history', label: 'Medical history', icon: ClipboardList },
  { path: '/patient/care-assist', label: 'CareAssist', icon: HeartHandshake },
];

function Overview({ role }: { role: UserRole }) {
  const { session } = useAuth();
  const openCareAssist = useCareAssistWidget();
  const first =
    session.status === 'authenticated'
      ? session.user.name.trim().split(/\s+/)[0]
      : undefined;
  const quick = {
    PATIENT: {
      label: 'Find a doctor',
      href: '/patient/doctors',
      copy: 'Find a doctor, manage appointments, and review your care records.',
    },
    DOCTOR: {
      label: 'Manage availability',
      href: '/doctor/schedule',
      copy: 'Review today’s patient queue and upcoming consultations.',
    },
    ADMIN: {
      label: 'Manage appointments',
      href: '/admin/appointments',
      copy: 'Monitor appointment activity and clinic operations.',
    },
  }[role];

  return (
    <>
      <SectionHeading
        title={first ? 'Hello, ' + first : 'Overview'}
        description={quick.copy}
        illustration={
          role === 'ADMIN' ? 'clinic' : role === 'DOCTOR' ? 'team' : 'doctor'
        }
        action={
          <Button asChild>
            <Link href={quick.href}>
              {quick.label}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        }
      />
      <div className="mt-4">
        <Counts role={role} />
      </div>
      {role === 'PATIENT' && (
        <nav
          aria-label="Quick actions"
          className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {patientLinks.map(({ path, label, icon: Icon }) =>
            path === '/patient/care-assist' ? (
              <Button
                key={path}
                type="button"
                variant="outline"
                className="h-auto min-h-10 justify-start whitespace-normal text-left"
                onClick={openCareAssist}
              >
                <Icon className="text-primary" aria-hidden />
                {label}
              </Button>
            ) : (
              <Button
                asChild
                key={path}
                variant="outline"
                className="h-auto min-h-10 justify-start whitespace-normal text-left"
              >
                <Link href={path}>
                  <Icon className="text-primary" aria-hidden />
                  {label}
                </Link>
              </Button>
            ),
          )}
        </nav>
      )}
      <div className="mt-6 grid min-w-0 items-start gap-6 xl:grid-cols-2">
        {role === 'ADMIN' ? (
          <>
            <AppointmentDistribution />
            <AppointmentSection
              role={role}
              view="recent"
              title="Recent appointment activity"
            />
          </>
        ) : role === 'PATIENT' ? (
          <>
            <PatientAppointments />
            <AppointmentSection
              role={role}
              view="in-consultation"
              title="In consultation"
              hideEmpty
            />
            <MedicalActivity />
          </>
        ) : (
          <>
            <AppointmentSection
              role={role}
              view="in-consultation"
              title="In consultation"
              hideEmpty
            />
            <AppointmentSection
              role={role}
              view="today"
              title="Today’s patient queue"
            />
            <AppointmentSection
              role={role}
              view="upcoming"
              title="Upcoming schedule"
            />
            <AppointmentSection
              role={role}
              view="unresolved"
              title="Past visits to resolve"
              hideEmpty
            />
          </>
        )}
      </div>
    </>
  );
}

export function PatientOverview() {
  return <Overview role="PATIENT" />;
}
export function DoctorOverview() {
  return <Overview role="DOCTOR" />;
}
export function AdminOverview() {
  return <Overview role="ADMIN" />;
}
