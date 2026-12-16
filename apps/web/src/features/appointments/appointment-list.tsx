'use client';

import {
  APPOINTMENT_STATUSES,
  type Appointment,
  type AppointmentFilters,
  type AppointmentStatus,
  type AppointmentView,
  type UserRole,
} from '@careflow/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';

import {
  ContentLoading,
  EmptyState,
  RequestProblem,
  SectionHeading,
} from '@/components/shared/feedback';
import { ChoiceField, CalendarField } from '@/components/shared/clinic-fields';
import { TextField } from '@/components/shared/form-fields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Pagination } from '@/features/doctors/doctor-directory';
import { ROLE_HOME } from '@/features/auth/role-path';
import { formatClinicDate } from '@/lib/clinic-format';
import { CLINIC_KEYS, clinicApi } from '@/services/clinic';
import { CLINICAL_KEYS, clinicalApi } from '@/services/clinical';

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
};

export const STATUS_TONE: Record<AppointmentStatus, string> = {
  PENDING: 'border-transparent bg-status-pending-surface text-status-pending',
  CONFIRMED:
    'border-transparent bg-status-confirmed-surface text-status-confirmed',
  COMPLETED:
    'border-transparent bg-status-completed-surface text-status-completed',
  CANCELLED: 'border-transparent bg-danger-surface text-destructive',
  NO_SHOW: 'border-transparent bg-muted text-muted-foreground',
};

export function AppointmentBadge({
  status,
  consultationStartedAt,
}: {
  status: AppointmentStatus;
  consultationStartedAt?: string | null;
}) {
  if (status === 'CONFIRMED' && consultationStartedAt) {
    return (
      <Badge
        variant="outline"
        className="border-transparent bg-secondary text-primary"
      >
        In consultation
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className={STATUS_TONE[status]}>
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export function appointmentTime(item: Appointment) {
  return formatClinicDate(item.startAt, item.timezone, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function AppointmentRows({
  items,
  role,
}: {
  items: Appointment[];
  role: UserRole;
}) {
  if (!items.length)
    return (
      <EmptyState title="No appointments to show">
        Try a different date or filter.
      </EmptyState>
    );
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={ROLE_HOME[role] + '/appointments/' + item.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-secondary/60 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:px-5"
          >
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">
                {role === 'PATIENT' ? item.doctor.name : item.patient.name}
              </p>
              <p className="break-words text-xs text-muted-foreground">
                {role === 'ADMIN' ? item.doctor.name + ' · ' : ''}
                {item.doctor.specialization}
              </p>
            </div>
            <div className="col-start-1 row-start-2 flex min-w-0 items-start gap-1.5 text-sm text-muted-foreground sm:col-start-2 sm:row-start-1">
              <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {appointmentTime(item)}
                <span className="block text-xs">{item.timezone}</span>
              </span>
            </div>
            <div className="col-start-2 row-span-2 row-start-1 flex items-center gap-1 sm:col-start-3 sm:row-span-1">
              <AppointmentBadge
                status={item.status}
                consultationStartedAt={item.consultationStartedAt}
              />
              <ChevronRight
                className="size-4 text-muted-foreground"
                aria-hidden
              />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const VIEWS: Record<UserRole, [AppointmentView, string][]> = {
  PATIENT: [
    ['upcoming', 'Upcoming'],
    ['in-consultation', 'In consultation'],
    ['past', 'Past'],
  ],
  DOCTOR: [
    ['today', 'Today'],
    ['upcoming', 'Upcoming'],
    ['in-consultation', 'In consultation'],
    ['unresolved', 'Unresolved'],
    ['past', 'History'],
  ],
  ADMIN: [
    ['all', 'All appointments'],
    ['today', 'Today'],
    ['upcoming', 'Upcoming'],
    ['past', 'History'],
  ],
};

function AdminAppointmentTable({ items }: { items: Appointment[] }) {
  if (!items.length)
    return <EmptyState title="No appointments match your filters" />;
  return (
    <>
      <div className="md:hidden">
        <AppointmentRows items={items} role="ADMIN" />
      </div>
      <div className="hidden rounded-xl border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Patient</TableHead>
              <TableHead>Doctor</TableHead>
              <TableHead>Clinic time</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="sr-only">Details</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="max-w-44 whitespace-normal break-words font-medium">
                  {item.patient.name}
                </TableCell>
                <TableCell className="max-w-44 whitespace-normal break-words">
                  {item.doctor.name}
                  <span className="block text-xs text-muted-foreground">
                    {item.doctor.specialization}
                  </span>
                </TableCell>
                <TableCell>
                  {appointmentTime(item)}
                  <span className="block text-xs text-muted-foreground">
                    {item.timezone}
                  </span>
                </TableCell>
                <TableCell>
                  <AppointmentBadge
                    status={item.status}
                    consultationStartedAt={item.consultationStartedAt}
                  />
                </TableCell>
                <TableCell>
                  <Button asChild variant="ghost" size="sm">
                    <Link href={'/admin/appointments/' + item.id}>
                      Details <ChevronRight aria-hidden />
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

export function AppointmentList({ role }: { role: UserRole }) {
  const [filters, setFilters] = useState<AppointmentFilters>({
    page: 1,
    view: VIEWS[role][0][0],
  });
  const deferred = useDeferredValue(filters);
  const admins = role === 'ADMIN';
  const settings = useQuery({
    queryKey: ['clinic-settings'],
    queryFn: ({ signal }) => clinicApi.settings(signal),
  });
  const list = useQuery({
    refetchInterval: 30_000,
    queryKey: [...CLINICAL_KEYS.appointments, role, deferred],
    queryFn: ({ signal }) => clinicalApi.appointments(deferred, admins, signal),
    placeholderData: keepPreviousData,
  });
  const doctors = useQuery({
    queryKey: [...CLINIC_KEYS.adminDoctors, 'appointment-filter'],
    queryFn: ({ signal }) => clinicApi.adminDoctors({ limit: 50 }, signal),
    enabled: admins,
  });
  function change(next: Partial<AppointmentFilters>) {
    setFilters((previous) => ({ ...previous, page: 1, ...next }));
  }

  return (
    <>
      <SectionHeading
        title="Appointments"
        illustration="appointments"
        description={
          admins
            ? 'Monitor clinic activity and manage cancellations.'
            : 'Review appointment times, details, and status.'
        }
      />
      <div className="mb-4 flex flex-wrap gap-2" aria-label="Appointment view">
        {VIEWS[role].map(([value, label]) => (
          <Button
            type="button"
            key={value}
            size="sm"
            variant={filters.view === value ? 'default' : 'outline'}
            aria-pressed={filters.view === value}
            onClick={() => change({ view: value })}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="mb-5 grid items-end gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField
          id="appointment-search"
          label="Search by name"
          value={filters.search ?? ''}
          onChange={(event) =>
            change({ search: event.target.value || undefined })
          }
        />
        <ChoiceField
          id="appointment-status"
          label="Status"
          value={filters.status ?? ''}
          onChange={(status) =>
            change({
              status: (status || undefined) as AppointmentStatus | undefined,
            })
          }
          options={[
            { value: '', label: 'All statuses' },
            ...APPOINTMENT_STATUSES.map((value) => ({
              value,
              label: STATUS_LABEL[value],
            })),
          ]}
        />
        {admins && (
          <ChoiceField
            id="appointment-doctor"
            label="Doctor"
            value={filters.doctorId ?? ''}
            disabled={doctors.isPending || doctors.isError}
            onChange={(value) => change({ doctorId: value || undefined })}
            options={[
              { value: '', label: 'All doctors' },
              ...(doctors.data?.items ?? []).map(({ id, name }) => ({
                value: id,
                label: name,
              })),
            ]}
          />
        )}
        <CalendarField
          id="appointment-from"
          label="From date"
          value={filters.from ?? ''}
          timezone={settings.data?.timezone}
          max={filters.to}
          onChange={(value) => change({ from: value || undefined })}
        />
        <CalendarField
          id="appointment-to"
          label="Through date"
          value={filters.to ?? ''}
          timezone={settings.data?.timezone}
          min={filters.from}
          onChange={(value) => change({ to: value || undefined })}
        />
        {admins && doctors.isError && (
          <RequestProblem
            error={doctors.error}
            retry={() => {
              void doctors.refetch();
            }}
          />
        )}
      </div>
      {list.isPending ? (
        <ContentLoading />
      ) : list.isError ? (
        <RequestProblem
          error={list.error}
          retry={() => {
            void list.refetch();
          }}
        />
      ) : (
        <>
          {admins ? (
            <AdminAppointmentTable items={list.data.items} />
          ) : (
            <AppointmentRows items={list.data.items} role={role} />
          )}
          <Pagination
            {...list.data}
            busy={list.isFetching}
            onPage={(page) => change({ page })}
          />
        </>
      )}
    </>
  );
}
