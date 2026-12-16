'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { DoctorSchedule, TimeOff, WorkingPeriod } from '@careflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { ConfirmAction } from '@/components/shared/confirm-action';
import {
  ContentLoading,
  EmptyState,
  MutationError,
  RequestProblem,
  SectionHeading,
} from '@/components/shared/feedback';
import {
  ChoiceField,
  ClinicDateTimeField,
} from '@/components/shared/clinic-fields';
import { TextField } from '@/components/shared/form-fields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  clinicInput,
  formatClinicDate,
  minutesToTime,
  timeToMinutes,
  WEEKDAYS,
} from '@/lib/clinic-format';
import { CLINIC_KEYS, clinicApi } from '@/services/clinic';

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const periodSchema = z
  .object({
    dayOfWeek: z.number().int().min(1).max(7),
    start: z.string().regex(timePattern, 'Use HH:MM in 24-hour format.'),
    end: z
      .string()
      .regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/, 'Use HH:MM or 24:00.'),
    isActive: z.boolean(),
  })
  .refine(({ start, end }) => timeToMinutes(start) < timeToMinutes(end), {
    path: ['end'],
    error: 'End must be after start.',
  });

const localDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const leaveSchema = z
  .object({
    startAt: z.string().regex(localDateTime, 'Choose a start date and time.'),
    endAt: z.string().regex(localDateTime, 'Choose an end date and time.'),
    reason: z.string().trim().max(500, 'Use 500 characters or fewer.'),
  })
  .refine(({ startAt, endAt }) => startAt < endAt, {
    path: ['endAt'],
    error: 'End must be after start.',
  });

const settingsSchema = z.object({
  consultationDuration: z.number().int().min(5).max(180),
  isAvailable: z.boolean(),
});

function ScheduleSettings({
  data,
  updated,
}: {
  data: DoctorSchedule;
  updated: () => void;
}) {
  const form = useForm({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      consultationDuration: data.consultationDuration,
      isAvailable: data.isAvailable,
    },
  });
  const mutation = useMutation({
    mutationFn: clinicApi.updateSchedule,
    onSuccess: updated,
  });
  return (
    <form
      className="mb-6 rounded-xl border bg-card p-5"
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      noValidate
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Consultation settings</h2>
        <Badge variant="outline">{data.timezone}</Badge>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <TextField
          id="schedule-duration"
          label="Duration in minutes"
          type="number"
          min={5}
          max={180}
          className="w-40"
          error={form.formState.errors.consultationDuration?.message}
          {...form.register('consultationDuration', { valueAsNumber: true })}
        />
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input type="checkbox" {...form.register('isAvailable')} /> Accepting
          appointments
        </label>
        <Button variant="outline" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Save settings'}
        </Button>
      </div>
      {mutation.error && (
        <div className="mt-3">
          <MutationError error={mutation.error} />
        </div>
      )}
    </form>
  );
}

function PeriodForm({
  period,
  done,
}: {
  period?: WorkingPeriod;
  done: () => void;
}) {
  const form = useForm({
    resolver: zodResolver(periodSchema),
    defaultValues: {
      dayOfWeek: period?.dayOfWeek ?? 1,
      start: period ? minutesToTime(period.startTime) : '09:00',
      end: period ? minutesToTime(period.endTime) : '12:00',
      isActive: period?.isActive ?? true,
    },
  });
  const mutation = useMutation({
    mutationFn: (values: z.output<typeof periodSchema>) =>
      clinicApi.savePeriod(
        {
          dayOfWeek: values.dayOfWeek,
          startTime: timeToMinutes(values.start),
          endTime: timeToMinutes(values.end),
          isActive: values.isActive,
        },
        period?.id,
      ),
    onSuccess: done,
  });
  return (
    <form
      onSubmit={form.handleSubmit((value) => mutation.mutate(value))}
      className="space-y-4"
      noValidate
    >
      <Controller
        name="dayOfWeek"
        control={form.control}
        render={({ field }) => (
          <ChoiceField
            id="schedule-day"
            label="Weekday"
            value={String(field.value)}
            onChange={(value) => field.onChange(Number(value))}
            options={WEEKDAYS.map((label, index) => ({
              label,
              value: String(index + 1),
            }))}
          />
        )}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          id="schedule-start"
          label="Start (HH:MM)"
          placeholder="09:00"
          error={form.formState.errors.start?.message}
          {...form.register('start')}
        />
        <TextField
          id="schedule-end"
          label="End (HH:MM)"
          placeholder="12:00"
          error={form.formState.errors.end?.message}
          {...form.register('end')}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...form.register('isActive')} /> Active period
      </label>
      <MutationError error={mutation.error} />
      <DialogFooter>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Save working period'}
        </Button>
      </DialogFooter>
    </form>
  );
}

function LeaveForm({
  item,
  timezone,
  done,
}: {
  item?: TimeOff;
  timezone: string;
  done: () => void;
}) {
  const form = useForm({
    resolver: zodResolver(leaveSchema),
    defaultValues: {
      startAt: item ? clinicInput(item.startAt, timezone) : '',
      endAt: item ? clinicInput(item.endAt, timezone) : '',
      reason: item?.reason ?? '',
    },
  });
  const mutation = useMutation({
    mutationFn: (values: z.output<typeof leaveSchema>) =>
      clinicApi.saveTimeOff(
        { ...values, reason: values.reason || null },
        item?.id,
      ),
    onSuccess: done,
  });
  return (
    <form
      onSubmit={form.handleSubmit((value) => mutation.mutate(value))}
      className="space-y-4"
      noValidate
    >
      <Controller
        name="startAt"
        control={form.control}
        render={({ field }) => (
          <ClinicDateTimeField
            id="leave-start"
            label="Starts"
            timezone={timezone}
            value={field.value}
            onChange={field.onChange}
            error={form.formState.errors.startAt?.message}
          />
        )}
      />
      <Controller
        name="endAt"
        control={form.control}
        render={({ field }) => (
          <ClinicDateTimeField
            id="leave-end"
            label="Ends"
            timezone={timezone}
            value={field.value}
            onChange={field.onChange}
            error={form.formState.errors.endAt?.message}
          />
        )}
      />
      <TextField
        id="leave-reason"
        label="Reason (optional)"
        error={form.formState.errors.reason?.message}
        {...form.register('reason')}
      />
      <MutationError error={mutation.error} />
      <DialogFooter>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Save time off'}
        </Button>
      </DialogFooter>
    </form>
  );
}

type Editor =
  | { kind: 'period'; period?: WorkingPeriod }
  | { kind: 'leave'; leave?: TimeOff };

export function SchedulePage() {
  const client = useQueryClient();
  const [editor, setEditor] = useState<Editor | undefined>();
  const schedule = useQuery({
    queryKey: CLINIC_KEYS.schedule,
    queryFn: ({ signal }) => clinicApi.schedule(signal),
  });

  function updated(message: string) {
    void client.invalidateQueries({ queryKey: CLINIC_KEYS.schedule });
    void client.invalidateQueries({ queryKey: CLINIC_KEYS.slots });
    void client.invalidateQueries({ queryKey: CLINIC_KEYS.doctors });
    toast.success(message);
    setEditor(undefined);
  }

  const data = schedule.data;
  return (
    <>
      <SectionHeading
        title="Schedule"
        illustration="appointments"
        description="Manage weekly working hours, consultation length, and time away from the clinic."
      />
      {schedule.isPending && <ContentLoading />}
      {schedule.isError && (
        <RequestProblem
          error={schedule.error}
          retry={() => {
            void schedule.refetch();
          }}
        />
      )}
      {data && (
        <>
          <ScheduleSettings
            data={data}
            updated={() => updated('Consultation settings saved')}
          />
          <section className="mb-6 overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:px-5">
              <h2 className="font-semibold">Weekly working hours</h2>
              <Button size="sm" onClick={() => setEditor({ kind: 'period' })}>
                <Plus aria-hidden /> Add period
              </Button>
            </div>
            <ul className="divide-y">
              {WEEKDAYS.map((day, index) => {
                const periods = data.workingPeriods.filter(
                  (item) => item.dayOfWeek === index + 1,
                );
                return (
                  <li
                    key={day}
                    className="grid gap-2 px-4 py-3 sm:grid-cols-[8rem_1fr] sm:px-5"
                  >
                    <span className="pt-1 text-sm font-medium">{day}</span>
                    {periods.length ? (
                      <ul className="space-y-2">
                        {periods.map((period) => (
                          <li
                            key={period.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-background px-2 py-1 sm:px-3"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="tabular-nums">
                                {minutesToTime(period.startTime)}–
                                {minutesToTime(period.endTime)}
                              </span>
                              {!period.isActive && (
                                <Badge variant="outline">Inactive</Badge>
                              )}
                            </div>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={
                                  'Edit ' +
                                  day +
                                  ' period at ' +
                                  minutesToTime(period.startTime)
                                }
                                onClick={() =>
                                  setEditor({ kind: 'period', period })
                                }
                              >
                                <Pencil aria-hidden />
                              </Button>
                              <ConfirmAction
                                trigger={
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={
                                      'Remove ' +
                                      day +
                                      ' period at ' +
                                      minutesToTime(period.startTime)
                                    }
                                  >
                                    <Trash2 aria-hidden />
                                  </Button>
                                }
                                title="Remove working period?"
                                description={
                                  day +
                                  ' ' +
                                  minutesToTime(period.startTime) +
                                  '–' +
                                  minutesToTime(period.endTime)
                                }
                                confirmLabel="Remove"
                                action={() => clinicApi.deletePeriod(period.id)}
                                onSuccess={() =>
                                  updated('Working period removed')
                                }
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="pt-1 text-sm text-muted-foreground">
                        No working hours
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="rounded-xl border bg-card p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">Upcoming time off</h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEditor({ kind: 'leave' })}
              >
                <Plus aria-hidden /> Add time off
              </Button>
            </div>
            {data.timeOff.length === 0 ? (
              <EmptyState title="No upcoming time off">
                Add leave to keep those dates out of appointment availability.
              </EmptyState>
            ) : (
              <ul className="divide-y">
                {data.timeOff.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div className="min-w-0">
                      <p className="flex items-start gap-2 text-sm font-medium">
                        <CalendarClock
                          className="mt-0.5 size-4 shrink-0 text-primary"
                          aria-hidden
                        />
                        {formatClinicDate(item.startAt, data.timezone, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}{' '}
                        –{' '}
                        {formatClinicDate(item.endAt, data.timezone, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                      {item.reason && (
                        <p className="mt-1 break-words text-sm text-muted-foreground">
                          {item.reason}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Edit time off"
                        onClick={() =>
                          setEditor({ kind: 'leave', leave: item })
                        }
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <ConfirmAction
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Remove time off"
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        }
                        title="Remove time off?"
                        description="Working hours during this time can become available again."
                        confirmLabel="Remove"
                        action={() => clinicApi.deleteTimeOff(item.id)}
                        onSuccess={() => updated('Time off removed')}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Dialog
            open={Boolean(editor)}
            onOpenChange={(open) => {
              if (!open) setEditor(undefined);
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editor?.kind === 'period'
                    ? editor.period
                      ? 'Edit working period'
                      : 'Add working period'
                    : editor?.leave
                      ? 'Edit time off'
                      : 'Add time off'}
                </DialogTitle>
                <DialogDescription>
                  Times are entered in {data.timezone}.
                </DialogDescription>
              </DialogHeader>
              {editor?.kind === 'period' && (
                <PeriodForm
                  period={editor.period}
                  done={() => updated('Working period saved')}
                />
              )}
              {editor?.kind === 'leave' && (
                <LeaveForm
                  item={editor.leave}
                  timezone={data.timezone}
                  done={() => updated('Time off saved')}
                />
              )}
            </DialogContent>
          </Dialog>
        </>
      )}
    </>
  );
}
