'use client';

import {
  appointmentWorkflow,
  type Appointment,
  type UserRole,
} from '@careflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, ClipboardList, Pill } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';

import { ConfirmAction } from '@/components/shared/confirm-action';
import {
  ContentLoading,
  MutationError,
  RequestProblem,
} from '@/components/shared/feedback';
import { FIELD_CLASS } from '@/components/shared/form-fields';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ROLE_HOME } from '@/features/auth/role-path';
import {
  ClinicalSummary,
  MedicationItems,
} from '@/features/clinical/clinical-summary';
import { ConsultationEditor } from '@/features/clinical/consultation-editor';
import { formatClinicDate } from '@/lib/clinic-format';
import { CLINIC_KEYS, clinicApi } from '@/services/clinic';
import { CLINICAL_KEYS, clinicalApi } from '@/services/clinical';
import { isTemporaryRequestError } from '@/types/api-error';
import { cn } from '@/lib/utils';
import { AccountAvatar } from '@/components/layouts/dashboard-shell';
import { AppointmentBadge, appointmentTime } from './appointment-list';
import { BookingDialog } from './booking-dialog';
import { invalidateClinical } from './invalidate-clinical';

function Cancellation({ id }: { id: string }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const cancellation = useMutation({
    mutationFn: () => clinicalApi.cancel(id, reason.trim()),
    onSuccess: () => {
      toast.success('Appointment cancelled');
      setOpen(false);
      setReason('');
      void invalidateClinical(client);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!cancellation.isPending) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">Cancel appointment</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel this appointment?</DialogTitle>
          <DialogDescription>
            This removes the appointment from the schedule.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!cancellation.isPending && reason.trim().length >= 3)
              cancellation.mutate();
          }}
        >
          <label
            className="block text-sm font-medium"
            htmlFor="cancellation-reason"
          >
            Reason for cancellation
          </label>
          <textarea
            id="cancellation-reason"
            className={FIELD_CLASS}
            rows={3}
            required
            minLength={3}
            maxLength={500}
            disabled={cancellation.isPending}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <MutationError error={cancellation.error} />
          <DialogFooter>
            <Button
              type="submit"
              variant="destructive"
              disabled={cancellation.isPending || reason.trim().length < 3}
            >
              {cancellation.isPending
                ? 'Cancellingâ€¦'
                : 'Confirm cancellation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function useAppointmentClock(startAt: string | undefined) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const start = startAt ? Date.parse(startAt) : Date.now();
    const { startOpensAt, noShowOpensAt } = appointmentWorkflow(
      'CONFIRMED',
      start,
      false,
      Date.now(),
    );
    const timers = [startOpensAt, start, noShowOpensAt]
      .map((time) => time - Date.now())
      .filter((delay) => delay >= 0 && delay < 2_147_483_647)
      .map((delay) => window.setTimeout(refresh, delay + 20));
    const interval = window.setInterval(refresh, 15_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      timers.forEach(window.clearTimeout);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [startAt]);
  return now;
}

const displayTime = (value: string | number, timezone: string) =>
  formatClinicDate(new Date(value).toISOString(), timezone, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

function AppointmentProgress({ item }: { item: Appointment }) {
  const steps = [
    { label: 'Requested', date: item.createdAt },
    { label: 'Confirmed', date: null },
    { label: 'In consultation', date: item.consultationStartedAt },
    { label: 'Completed', date: item.completedAt },
  ];
  let current =
    item.status === 'COMPLETED'
      ? 3
      : item.consultationStartedAt
        ? 2
        : item.status === 'CONFIRMED'
          ? 1
          : 0;
  const terminal = item.status === 'CANCELLED' || item.status === 'NO_SHOW';
  if (terminal) {
    current = item.status === 'NO_SHOW' ? 2 : 1;
    steps.splice(current, steps.length, {
      label: item.status === 'NO_SHOW' ? 'No-show' : 'Cancelled',
      date: item.noShowAt ?? item.cancelledAt,
    });
  }
  return (
    <ol
      aria-label="Appointment progress"
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
    >
      {steps.map(({ label, date }, index) => (
        <li
          key={label}
          aria-current={index === current ? 'step' : undefined}
          className={cn(
            'min-w-0 rounded-md border-t-2 px-2 py-1.5 text-xs',
            index < current && 'border-primary/45 text-foreground',
            index === current &&
              (terminal
                ? 'border-destructive bg-danger-surface text-destructive'
                : 'border-primary bg-secondary text-primary'),
            index > current && 'border-border text-muted-foreground',
          )}
        >
          <span className="flex items-baseline gap-1.5 font-medium">
            {index < current && (
              <Check
                className="size-3 shrink-0 self-center"
                aria-label="Complete"
              />
            )}
            {label}
          </span>
          {date && (
            <time className="mt-0.5 block text-[0.7rem]" dateTime={date}>
              {displayTime(date, item.timezone)}
            </time>
          )}
        </li>
      ))}
    </ol>
  );
}

function UnavailableAction({
  label,
  explanation,
  variant,
}: {
  label: string;
  explanation: string;
  variant?: 'outline';
}) {
  const id = useId();
  return (
    <span
      tabIndex={0}
      aria-label={label}
      aria-describedby={id}
      className="group relative inline-flex cursor-not-allowed rounded-md focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Button type="button" disabled variant={variant}>
        {label}
      </Button>
      <span className="sr-only" id={id}>
        {explanation}
      </span>
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 hidden w-max max-w-56 rounded-md bg-foreground px-2 py-1 text-xs text-background sm:group-hover:block sm:group-focus-visible:block"
      >
        {explanation}
      </span>
    </span>
  );
}

function ClinicalArea({
  item,
  role,
  canComplete,
}: {
  item: Appointment;
  role: UserRole;
  canComplete: boolean;
}) {
  const completed = item.status === 'COMPLETED';
  const query = useQuery({
    queryKey: [...CLINICAL_KEYS.consultation, item.id, item.status],
    queryFn: ({ signal }) => clinicalApi.consultation(item.id, signal),
  });

  if (query.isPending) return <ContentLoading />;
  if (!query.data || (query.isError && !isTemporaryRequestError(query.error)))
    return (
      <RequestProblem error={query.error} retry={() => void query.refetch()} />
    );
  if (!completed)
    return (
      <>
        {query.isError && (
          <RequestProblem
            error={query.error}
            retry={() => void query.refetch()}
          />
        )}
        <ConsultationEditor
          id={item.id}
          draft={query.data}
          canCompleteNow={canComplete}
          completionOpensAt={displayTime(item.startAt, item.timezone)}
        />
      </>
    );
  const { prescription, followUpDate } = query.data;
  return (
    <div className="space-y-3">
      {role === 'PATIENT' && (
        <nav
          aria-label="Completed appointment actions"
          className="flex flex-wrap gap-2"
        >
          <Button asChild size="sm">
            <a href="#consultation-summary">View consultation summary</a>
          </Button>
          {prescription && (
            <Button asChild variant="outline" size="sm">
              <Link href={'/patient/prescriptions/' + prescription.id}>
                <Pill aria-hidden /> View prescription
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href="/patient/history">View medical history</Link>
          </Button>
          {followUpDate && (
            <Button asChild variant="outline" size="sm">
              <Link href={'/patient/doctors/' + item.doctor.id + '?book=1'}>
                Book a follow-up
              </Link>
            </Button>
          )}
        </nav>
      )}
      <div id="consultation-summary" className="scroll-mt-20" tabIndex={-1}>
        <ClinicalSummary record={query.data} />
      </div>
      {role === 'DOCTOR' && prescription && (
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 font-semibold">Finalized prescription</h2>
          <MedicationItems items={prescription.items} />
        </section>
      )}
    </div>
  );
}

const patientMessages = {
  PENDING: 'Waiting for doctor confirmation.',
  CONFIRMED: 'Appointment confirmed. Attend the clinic at the scheduled time.',
  COMPLETED: 'Your consultation summary is available.',
  CANCELLED: 'Appointment cancelled.',
  NO_SHOW: 'Appointment marked as missed.',
};
const clinicianMessages = {
  ...patientMessages,
  CONFIRMED: 'Appointment confirmed.',
  COMPLETED: 'Consultation completed.',
};

export function AppointmentDetail({
  id,
  role,
}: {
  id: string;
  role: UserRole;
}) {
  const client = useQueryClient();
  const key = [...CLINICAL_KEYS.appointments, role, id];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => clinicalApi.appointment(id, signal),
    refetchInterval: role === 'PATIENT' ? 15_000 : false,
  });
  const item = query.data;
  const now = useAppointmentClock(item?.startAt);
  const policy = item
    ? appointmentWorkflow(
        item.status,
        Date.parse(item.startAt),
        Boolean(item.consultationStartedAt),
        now,
      )
    : undefined;
  const isDoctor = role === 'DOCTOR';
  const reschedule = role === 'PATIENT' && policy?.canReschedule;
  const doctor = useQuery({
    enabled: Boolean(reschedule),
    queryKey: [...CLINIC_KEYS.doctors, item?.doctor.id],
    queryFn: ({ signal }) => clinicApi.doctor(item!.doctor.id, signal),
  });
  const start = useMutation({
    mutationFn: () => clinicalApi.startConsultation(id),
    onSuccess: (updated) => {
      client.setQueryData(key, updated);
      toast.success('Consultation started');
      void invalidateClinical(client);
    },
    onError: () => void query.refetch(),
  });
  const back = (
    <Button asChild variant="ghost" size="sm" className="mb-2">
      <Link href={ROLE_HOME[role] + '/appointments'}>
        <ArrowLeft aria-hidden /> Appointments
      </Link>
    </Button>
  );
  if (query.isPending)
    return (
      <>
        {back}
        <ContentLoading />
      </>
    );
  if (
    !item ||
    !policy ||
    (query.isError && !isTemporaryRequestError(query.error))
  )
    return (
      <>
        {back}
        <RequestProblem
          error={query.error}
          retry={() => void query.refetch()}
        />
      </>
    );

  const clinicianActions =
    isDoctor && item.status === 'CONFIRMED' && !policy.inConsultation;
  const availableFrom = displayTime(policy.startOpensAt, item.timezone);
  const noShowFrom = displayTime(policy.noShowOpensAt, item.timezone);
  const scheduled = appointmentTime(item);
  return (
    <div className="space-y-3">
      {back}
      {query.isError && (
        <RequestProblem
          error={query.error}
          retry={() => void query.refetch()}
        />
      )}
      <section
        aria-labelledby="appointment-heading"
        className="space-y-3 rounded-xl border bg-card p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1
            id="appointment-heading"
            className="text-xl font-semibold tracking-tight"
          >
            Appointment details
          </h1>
          <AppointmentBadge
            status={item.status}
            consultationStartedAt={item.consultationStartedAt}
          />
        </div>
        <AppointmentProgress item={item} />
        <dl className="grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-3">
          {role !== 'PATIENT' && (
            <div>
              <dt className="text-xs text-muted-foreground">Patient</dt>
              <dd className="mt-1 flex items-center gap-2 break-words font-medium">
                <AccountAvatar {...item.patient} /> {item.patient.name}
              </dd>
            </div>
          )}
          {!isDoctor && (
            <div>
              <dt className="text-xs text-muted-foreground">Doctor</dt>
              <dd className="break-words font-medium">{item.doctor.name}</dd>
              <dd className="text-sm text-muted-foreground">
                {item.doctor.specialization}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-muted-foreground">Scheduled time</dt>
            <dd className="font-medium">{scheduled}</dd>
            <dd className="text-xs text-muted-foreground">
              {(Date.parse(item.endAt) - Date.parse(item.startAt)) / 60_000}{' '}
              minutes · {item.timezone}
            </dd>
          </div>
          {item.reason && (
            <div className="sm:col-span-2 lg:col-span-1">
              <dt className="text-xs text-muted-foreground">
                Appointment reason
              </dt>
              <dd className="whitespace-pre-wrap break-words text-sm">
                {item.reason}
              </dd>
            </div>
          )}
          {item.cancellationReason && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground">
                Cancellation reason
              </dt>
              <dd className="whitespace-pre-wrap break-words text-sm">
                {item.cancellationReason}
              </dd>
            </div>
          )}
        </dl>
      </section>
      <section
        aria-labelledby="consultation-status"
        className="space-y-2 rounded-xl border bg-card p-4"
      >
        <h2 id="consultation-status" className="font-semibold">
          Consultation status
        </h2>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {policy.inConsultation
            ? role === 'PATIENT'
              ? 'Your consultation is in progress.'
              : 'The consultation is in progress.'
            : clinicianActions
              ? policy.canStart
                ? 'You can start the consultation now.'
                : 'Scheduled for ' +
                  scheduled +
                  '. You can start from ' +
                  availableFrom +
                  '.'
              : (role === 'PATIENT' ? patientMessages : clinicianMessages)[
                  item.status
                ]}
        </p>
        {clinicianActions && !policy.canMarkNoShow && (
          <p className="text-xs text-muted-foreground">
            Mark no-show becomes available from {noShowFrom} if the consultation
            has not started.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 empty:hidden">
          {clinicianActions &&
            (policy.canStart ? (
              <Button
                className="cursor-pointer"
                disabled={start.isPending}
                onClick={() => start.mutate()}
              >
                <ClipboardList aria-hidden />{' '}
                {start.isPending ? 'Starting…' : 'Start consultation'}
              </Button>
            ) : (
              <UnavailableAction
                label="Start consultation"
                explanation={'Available from ' + availableFrom}
              />
            ))}
          {isDoctor && item.status === 'PENDING' && (
            <ConfirmAction
              trigger={
                <Button className="cursor-pointer">Confirm appointment</Button>
              }
              title="Confirm appointment?"
              description="The patient will see the appointment as confirmed."
              confirmLabel="Confirm appointment"
              destructive={false}
              action={() => clinicalApi.status(item.id, 'CONFIRMED')}
              onSuccess={() => {
                toast.success('Appointment confirmed');
                void invalidateClinical(client);
              }}
            />
          )}
          {policy.canCancel && (role !== 'PATIENT' || policy.canReschedule) && (
            <Cancellation id={item.id} />
          )}
          {reschedule && doctor.data && (
            <BookingDialog doctor={doctor.data} appointmentId={item.id} />
          )}
          {clinicianActions &&
            (policy.canMarkNoShow ? (
              <ConfirmAction
                trigger={
                  <Button variant="outline" className="cursor-pointer">
                    Mark no-show
                  </Button>
                }
                title="Mark this appointment as a no-show?"
                description="This closes the appointment and records it as missed."
                confirmLabel="Mark no-show"
                action={() => clinicalApi.status(item.id, 'NO_SHOW')}
                onSuccess={() => {
                  toast.success('Appointment marked as no-show');
                  void invalidateClinical(client);
                }}
              />
            ) : (
              <UnavailableAction
                variant="outline"
                label="Mark no-show"
                explanation={
                  'Available from ' +
                  noShowFrom +
                  ' if the consultation has not started.'
                }
              />
            ))}
        </div>
        <MutationError error={start.error} />
        {reschedule && doctor.isError && (
          <RequestProblem
            error={doctor.error}
            retry={() => void doctor.refetch()}
          />
        )}
      </section>
      {((item.status === 'COMPLETED' && role !== 'ADMIN') ||
        (isDoctor && policy.inConsultation)) && (
        <ClinicalArea
          item={item}
          role={role}
          canComplete={policy.canComplete}
        />
      )}
    </div>
  );
}
