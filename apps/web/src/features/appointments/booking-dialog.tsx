'use client';

import type { DoctorDetails } from '@careflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Check, Clock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import {
  ContentLoading,
  MutationError,
  RequestProblem,
} from '@/components/shared/feedback';
import {
  CalendarField,
  clinicDay,
  addCalendarDays,
} from '@/components/shared/clinic-fields';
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
import { formatClinicDate, formatFee } from '@/lib/clinic-format';
import { CLINIC_KEYS, clinicApi } from '@/services/clinic';
import { clinicalApi } from '@/services/clinical';
import { getApiError } from '@/types/api-error';
import { SlotGrid } from './slot-grid';
import { invalidateClinical } from './invalidate-clinical';

function BookingForm({
  doctor,
  appointmentId,
  initialSlot,
}: {
  doctor: DoctorDetails;
  appointmentId?: string;
  initialSlot?: { startAt: string; zone: string };
}) {
  const client = useQueryClient();
  const [day, setDay] = useState(
    initialSlot
      ? clinicDay(initialSlot.zone, new Date(initialSlot.startAt))
      : '',
  );
  const [startAt, setStartAt] = useState(initialSlot?.startAt ?? '');
  const [reason, setReason] = useState('');
  const slots = useQuery({
    queryKey: [...CLINIC_KEYS.slots, doctor.id, day],
    queryFn: ({ signal }) =>
      clinicApi.slots(doctor.id, day || undefined, signal),
    staleTime: 5000,
  });
  const booking = useMutation({
    mutationFn: () =>
      appointmentId
        ? clinicalApi.reschedule(appointmentId, startAt)
        : clinicalApi.book({
            doctorId: doctor.id,
            startAt,
            reason: reason.trim(),
          }),
    onSuccess: () => {
      void invalidateClinical(client);
    },
    onError: (error) => {
      if (
        getApiError(error).statusCode === 409 ||
        (getApiError(error).statusCode === 400 &&
          Date.parse(startAt) <= Date.now())
      ) {
        setStartAt('');
        void client.invalidateQueries({ queryKey: CLINIC_KEYS.slots });
      }
    },
  });

  if (booking.data)
    return (
      <div className="space-y-3">
        <p className="flex items-center gap-2 font-medium text-primary">
          <Check className="size-4" aria-hidden />
          {appointmentId ? 'Appointment rescheduled' : 'Appointment requested'}
        </p>
        <p className="text-sm text-muted-foreground">
          {formatClinicDate(booking.data.startAt, booking.data.timezone, {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}{' '}
          · {booking.data.timezone}
        </p>
        <DialogFooter>
          <Button asChild>
            <Link href={'/patient/appointments/' + booking.data.id}>
              View appointment
            </Link>
          </Button>
        </DialogFooter>
      </div>
    );

  const zone = slots.data?.timezone;
  const selectionAvailable = slots.data?.scheduledSlots.some(
    (slot) => slot.startAt === startAt && slot.status === 'AVAILABLE',
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (
          startAt &&
          selectionAvailable &&
          (appointmentId || reason.trim().length >= 3) &&
          !booking.isPending
        )
          booking.mutate();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background p-3 text-sm">
        <span>
          <strong>{doctor.name}</strong>
          <br />
          <span className="text-muted-foreground">
            {doctor.specialization.name}
          </span>
        </span>
        <span className="text-right">
          <strong>{formatFee(doctor.consultationFee)}</strong>
          <br />
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Clock className="size-3" aria-hidden />
            {doctor.consultationDuration} min
          </span>
        </span>
      </div>
      <CalendarField
        id="booking-date"
        label="Week starting"
        timezone={zone}
        value={day}
        min={zone ? clinicDay(zone) : undefined}
        max={zone ? addCalendarDays(clinicDay(zone), 90) : undefined}
        disabled={booking.isPending || !zone}
        onChange={(next) => {
          setDay(next);
          setStartAt('');
        }}
      />
      {slots.isPending && <ContentLoading />}
      {slots.isError && (
        <RequestProblem
          error={slots.error}
          retry={() => {
            void slots.refetch();
          }}
        />
      )}
      {zone && (
        <fieldset className="space-y-2" disabled={booking.isPending}>
          <legend className="text-sm font-medium">
            Scheduled times · {zone}
          </legend>
          <SlotGrid
            slots={slots.data?.scheduledSlots ?? []}
            zone={zone}
            selected={startAt}
            onSelect={setStartAt}
          />
          {startAt && !selectionAvailable && (
            <p role="status" className="text-sm text-destructive">
              This time is no longer available. Choose another time.
            </p>
          )}
        </fieldset>
      )}
      {!appointmentId && (
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="booking-reason">
            Reason for appointment
          </label>
          <textarea
            id="booking-reason"
            disabled={booking.isPending}
            className={FIELD_CLASS}
            rows={3}
            required
            minLength={3}
            maxLength={1000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Use fictional information for this demo."
          />
        </div>
      )}
      <MutationError error={booking.error} />
      <DialogFooter>
        <Button
          type="submit"
          disabled={
            booking.isPending ||
            !startAt ||
            !selectionAvailable ||
            Boolean(!appointmentId && reason.trim().length < 3)
          }
        >
          {booking.isPending
            ? 'Saving…'
            : appointmentId
              ? 'Confirm new time'
              : 'Request appointment'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function BookingDialog({
  doctor,
  appointmentId,
  initialSlot,
  initiallyOpen = false,
}: {
  doctor: DoctorDetails;
  appointmentId?: string;
  initialSlot?: { startAt: string; zone: string };
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen && doctor.isAvailable);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          disabled={!doctor.isAvailable}
          variant={appointmentId ? 'outline' : 'default'}
        >
          <CalendarPlus aria-hidden />
          {appointmentId ? 'Reschedule' : 'Book appointment'}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {appointmentId ? 'Reschedule appointment' : 'Book appointment'}
          </DialogTitle>
          <DialogDescription>
            {appointmentId
              ? 'Choose a new time with the same doctor.'
              : 'Choose a time and send a request to the doctor.'}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <BookingForm
            doctor={doctor}
            appointmentId={appointmentId}
            initialSlot={initialSlot}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
