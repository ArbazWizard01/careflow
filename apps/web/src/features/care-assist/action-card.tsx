'use client';

import type {
  AssistAction,
  AssistActionInput,
  AssistAppointment,
  AssistBlock,
  AssistDoctor,
  AssistSlot,
  AssistUsage,
} from '@careflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  CalendarCheck,
  Clock,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AccountAvatar } from '@/components/layouts/dashboard-shell';
import {
  CalendarField,
  addCalendarDays,
  clinicDay,
} from '@/components/shared/clinic-fields';
import { ContentLoading, RequestProblem } from '@/components/shared/feedback';
import { FIELD_CLASS } from '@/components/shared/form-fields';
import { SlotGrid } from '@/features/appointments/slot-grid';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AppointmentBadge } from '@/features/appointments/appointment-list';
import { invalidateClinical } from '@/features/appointments/invalidate-clinical';
import { formatClinicDate, formatFee } from '@/lib/clinic-format';
import { ASSIST_KEYS, careAssist } from '@/services/care-assist';

const actionLabel = {
  BOOK: 'Book appointment',
  RESCHEDULE: 'Reschedule appointment',
  CANCEL: 'Cancel appointment',
} as const;

function useAssistClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function Confirmation({
  prepared,
  onReset,
}: {
  prepared: AssistAction;
  onReset: () => void;
}) {
  const client = useQueryClient();
  const [snapshot, setSnapshot] = useState(prepared);
  const now = useAssistClock();
  const confirmation = useMutation({
    mutationFn: async () => {
      try {
        return await careAssist.confirm(prepared.id);
      } catch (error) {
        const latest = await careAssist.action(prepared.id).catch(() => null);
        if (latest) setSnapshot(latest);
        if (latest?.state === 'SUCCEEDED') return latest;
        throw error;
      }
    },
    onSuccess: (saved) => {
      setSnapshot(saved);
      void invalidateClinical(client);
      void client.invalidateQueries({ queryKey: ASSIST_KEYS.slots });
    },
  });
  if (snapshot.result) {
    return (
      <section
        className="space-y-3 rounded-lg border bg-secondary p-3 text-sm"
        aria-live="polite"
      >
        <p className="flex items-center gap-2 font-semibold text-primary">
          <CalendarCheck className="size-4" aria-hidden />
          {snapshot.type === 'BOOK'
            ? 'Appointment requested'
            : snapshot.type === 'RESCHEDULE'
              ? 'Appointment rescheduled'
              : 'Appointment cancelled'}
        </p>
        <AppointmentBadge status={snapshot.result.status} />
        <Button size="sm" variant="outline" asChild>
          <Link href={'/patient/appointments/' + snapshot.result.appointmentId}>
            View appointment <ArrowUpRight aria-hidden />
          </Link>
        </Button>
      </section>
    );
  }
  const expired =
    snapshot.state === 'EXPIRED' || Date.parse(snapshot.expiresAt) <= now;
  return (
    <section className="space-y-3 rounded-lg border bg-card p-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <ShieldCheck className="size-4 text-primary" aria-hidden /> Review{' '}
        {actionLabel[prepared.type].toLowerCase()}
      </h3>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Doctor</dt>
          <dd>
            {prepared.doctor.name} · {prepared.doctor.specialization}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Clinic time</dt>
          <dd>
            {formatClinicDate(prepared.startAt, prepared.timezone, {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}{' '}
            · {prepared.timezone}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Duration</dt>
          <dd>{prepared.doctor.consultationDuration} minutes</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Consultation fee</dt>
          <dd>{formatFee(prepared.doctor.consultationFee)}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Reason</dt>
          <dd className="break-words">
            {prepared.reason || 'No reason on file'}
          </dd>
        </div>
      </dl>
      {expired ? (
        <p className="text-sm text-destructive">
          This confirmation expired. Review the appointment again.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Confirm by{' '}
          {formatClinicDate(prepared.expiresAt, prepared.timezone, {
            hour: 'numeric',
            minute: '2-digit',
          })}
          .
        </p>
      )}
      {confirmation.isError && !expired && (
        <RequestProblem error={confirmation.error} />
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={confirmation.isPending}
          onClick={onReset}
        >
          {expired || confirmation.isError ? 'Review again' : 'Back'}
        </Button>
        <Button
          size="sm"
          variant={prepared.type === 'CANCEL' ? 'destructive' : 'default'}
          disabled={expired || confirmation.isPending}
          onClick={() => confirmation.mutate()}
        >
          {confirmation.isPending
            ? 'Confirming…'
            : confirmation.isError
              ? 'Retry confirmation'
              : prepared.type === 'CANCEL'
                ? 'Confirm cancellation'
                : prepared.type === 'RESCHEDULE'
                  ? 'Confirm rescheduling'
                  : 'Confirm booking'}
        </Button>
      </div>
    </section>
  );
}

function PrepareForm({
  draft,
  onBack,
  onReasonChange,
}: {
  draft: AssistActionInput;
  onBack: () => void;
  onReasonChange?: (reason: string) => void;
}) {
  const [reason, setReason] = useState('reason' in draft ? draft.reason : '');
  const request = useRef<{ key: string; data: string } | null>(null);
  const client = useQueryClient();
  const preparation = useMutation({
    mutationFn: () => {
      const action =
        draft.type === 'RESCHEDULE'
          ? draft
          : { ...draft, reason: reason.trim() };
      const data = JSON.stringify(action);
      if (!request.current || request.current.data !== data)
        request.current = { data, key: crypto.randomUUID() };
      return careAssist.prepare(request.current.key, action);
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: ASSIST_KEYS.slots });
    },
  });
  if (preparation.data) {
    return (
      <Confirmation
        prepared={preparation.data}
        onReset={() => {
          void client.invalidateQueries({ queryKey: ASSIST_KEYS.slots });
          onBack();
        }}
      />
    );
  }
  const reasonRequired = draft.type !== 'RESCHEDULE';
  return (
    <form
      className="space-y-3 rounded-lg border bg-card p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (
          !preparation.isPending &&
          (!reasonRequired || reason.trim().length >= 3)
        )
          preparation.mutate();
      }}
    >
      <p className="text-sm font-medium">{actionLabel[draft.type]}</p>
      {reasonRequired && (
        <label className="block space-y-2 text-sm">
          <span>
            {draft.type === 'CANCEL'
              ? 'Cancellation reason'
              : 'Appointment reason'}
          </span>
          <textarea
            className={FIELD_CLASS}
            maxLength={draft.type === 'CANCEL' ? 500 : 1000}
            rows={2}
            value={reason}
            placeholder="Use fictional information only."
            onChange={(event) => {
              setReason(event.target.value);
              onReasonChange?.(event.target.value);
            }}
            required
            minLength={3}
          />
        </label>
      )}
      {preparation.isError && <RequestProblem error={preparation.error} />}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={preparation.isPending}
          onClick={onBack}
        >
          Back
        </Button>
        <Button
          size="sm"
          disabled={
            preparation.isPending ||
            (reasonRequired && reason.trim().length < 3)
          }
        >
          {preparation.isPending ? 'Preparing…' : 'Review changes'}
        </Button>
      </div>
    </form>
  );
}

function SlotPicker({
  doctor,
  usage,
  initialDate,
  initialSlots,
  appointmentId,
}: {
  doctor: Pick<AssistDoctor, 'id' | 'name'>;
  usage: AssistUsage;
  initialDate?: string | null;
  initialSlots?: AssistSlot[];
  appointmentId?: string;
}) {
  const [date, setDate] = useState(initialDate || usage.today);
  const [draft, setDraft] = useState<AssistActionInput>();
  const [reasonDraft, setReasonDraft] = useState('');
  const slots = useQuery({
    queryKey: [...ASSIST_KEYS.slots, doctor.id, date, appointmentId],
    queryFn: ({ signal }) =>
      careAssist.slots(doctor.id, date, appointmentId, signal),
    staleTime: 5000,
    placeholderData:
      initialSlots && date === initialDate
        ? {
            text: '',
            blocks: [
              {
                kind: 'slots',
                doctor: {
                  ...doctor,
                  avatarUrl: null,
                  specialization: '',
                  consultationFee: '',
                  consultationDuration: 0,
                },
                date,
                timezone: usage.timezone,
                slots: initialSlots,
                appointmentId,
              },
            ],
          }
        : undefined,
  });
  return (
    <section className="space-y-3 rounded-lg border bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{doctor.name}</h3>
          <p className="text-xs text-muted-foreground">{usage.timezone}</p>
        </div>
        <CalendarField
          label="Appointment date"
          timezone={usage.timezone}
          value={date}
          min={usage.today}
          max={addCalendarDays(usage.today, 90)}
          clear={false}
          onChange={(value) => {
            setDraft(undefined);
            setDate(value);
          }}
        />
      </div>
      {draft ? (
        <PrepareForm
          key={JSON.stringify(draft)}
          draft={draft}
          onBack={() => setDraft(undefined)}
          onReasonChange={setReasonDraft}
        />
      ) : slots.isPending ? (
        <ContentLoading />
      ) : slots.isError ? (
        <RequestProblem
          error={slots.error}
          retry={() => {
            void slots.refetch();
          }}
        />
      ) : (
        <SlotGrid
          slots={slots.data.blocks.flatMap((entry) =>
            entry.kind === 'slots' ? entry.slots : [],
          )}
          zone={usage.timezone}
          hideDay
          onSelect={(startAt) => {
            if (!slots.isPlaceholderData)
              setDraft(
                appointmentId
                  ? { type: 'RESCHEDULE', appointmentId, startAt }
                  : {
                      type: 'BOOK',
                      doctorId: doctor.id,
                      startAt,
                      reason: reasonDraft,
                    },
              );
          }}
        />
      )}
    </section>
  );
}

export function StructuredBlock({
  block,
  usage,
}: {
  block: AssistBlock;
  usage: AssistUsage;
}) {
  const [doctor, setDoctor] = useState<AssistDoctor>();
  const [appointment, setAppointment] = useState<AssistAppointment>();
  if (block.kind === 'link')
    return (
      <Button asChild size="sm" variant="outline">
        <Link href={block.href}>
          {block.label} <ArrowUpRight aria-hidden />
        </Link>
      </Button>
    );
  if (block.kind === 'specializations')
    return (
      <div className="flex flex-wrap gap-2">
        {block.names.map((name) => (
          <Badge key={name} variant="secondary">
            {name}
          </Badge>
        ))}
      </div>
    );
  if (block.kind === 'slots')
    return (
      <SlotPicker
        doctor={block.doctor}
        usage={usage}
        initialDate={block.date}
        initialSlots={block.slots}
        appointmentId={block.appointmentId}
      />
    );
  if (block.kind === 'appointments')
    return (
      <div className="grid gap-2">
        {block.items.map((item) => (
          <article
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm"
          >
            <div>
              <p className="font-semibold">{item.doctor}</p>
              <p className="text-muted-foreground">
                {formatClinicDate(item.startAt, item.timezone, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </p>
            </div>
            <AppointmentBadge status={item.status} />
            {block.intent === 'VIEW' ? (
              <Button size="sm" variant="outline" asChild>
                <Link href={'/patient/appointments/' + item.id}>
                  View appointment
                </Link>
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAppointment(item)}
              >
                {block.intent === 'RESCHEDULE'
                  ? 'Choose a new time'
                  : 'Review cancellation'}
              </Button>
            )}
          </article>
        ))}
        {appointment &&
          (block.intent === 'RESCHEDULE' ? (
            <SlotPicker
              key={appointment.id}
              doctor={{ id: appointment.doctorId, name: appointment.doctor }}
              usage={usage}
              initialDate={clinicDay(
                usage.timezone,
                new Date(appointment.startAt),
              )}
              appointmentId={appointment.id}
            />
          ) : (
            <PrepareForm
              key={appointment.id}
              draft={{
                type: 'CANCEL',
                appointmentId: appointment.id,
                reason: '',
              }}
              onBack={() => setAppointment(undefined)}
            />
          ))}
      </div>
    );
  return (
    <div className="grid gap-2">
      {block.items.map((item) => (
        <article
          key={item.id}
          className="min-w-0 space-y-2 rounded-lg border bg-card p-2.5 text-sm sm:p-3"
        >
          <div className="flex min-w-0 items-start gap-2">
            <AccountAvatar {...item} />
            <div className="min-w-0 flex-1 wrap-break-word">
              <p className="font-semibold">{item.name}</p>
              <p className="flex items-center gap-1 text-muted-foreground">
                <Stethoscope className="size-3" aria-hidden />
                {item.specialization}
              </p>
              {(item.qualification || item.experienceYears !== undefined) && (
                <p className="text-xs text-muted-foreground">
                  {[
                    item.qualification,
                    item.experienceYears === undefined
                      ? null
                      : item.experienceYears + ' years of experience',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="size-3" aria-hidden />
                {item.consultationDuration} min ·{' '}
                {formatFee(item.consultationFee)}
              </p>
              {item.isAvailable !== undefined && (
                <p className="text-xs text-muted-foreground">
                  {item.isAvailable
                    ? 'Accepting appointments'
                    : 'Appointments paused'}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="ghost" asChild>
              <Link href={'/patient/doctors/' + item.id}>View profile</Link>
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDoctor(item)}>
              Check availability
            </Button>
            {item.isAvailable && (
              <Button size="sm" asChild>
                <Link href={'/patient/doctors/' + item.id + '?book=1'}>
                  Book appointment
                </Link>
              </Button>
            )}
          </div>
        </article>
      ))}
      {doctor && (
        <SlotPicker
          key={doctor.id}
          doctor={doctor}
          usage={usage}
          initialDate={block.date}
        />
      )}
    </div>
  );
}
