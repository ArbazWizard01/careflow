'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, Clock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AccountAvatar } from '@/components/layouts/dashboard-shell';
import { ContentLoading, RequestProblem } from '@/components/shared/feedback';
import {
  CalendarField,
  clinicDay,
  addCalendarDays,
} from '@/components/shared/clinic-fields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatFee } from '@/lib/clinic-format';
import { SlotGrid } from '@/features/appointments/slot-grid';
import { BookingDialog } from '@/features/appointments/booking-dialog';
import { CLINIC_KEYS, clinicApi } from '@/services/clinic';
import { isTemporaryRequestError } from '@/types/api-error';

export function DoctorDetail({
  id,
  bookOnOpen = false,
}: {
  id: string;
  bookOnOpen?: boolean;
}) {
  const [date, setDate] = useState('');
  const [selected, setSelected] = useState('');
  const doctor = useQuery({
    queryKey: [...CLINIC_KEYS.doctors, id],
    queryFn: ({ signal }) => clinicApi.doctor(id, signal),
  });
  const slots = useQuery({
    queryKey: [...CLINIC_KEYS.slots, id, date],
    queryFn: ({ signal }) => clinicApi.slots(id, date || undefined, signal),
    enabled: !!doctor.data,
    staleTime: 10_000,
  });
  const back = (
    <Button asChild variant="ghost" size="sm" className="mb-4">
      <Link href="/patient/doctors">
        <ArrowLeft aria-hidden /> Find doctors
      </Link>
    </Button>
  );
  if (doctor.isPending)
    return (
      <>
        {back}
        <ContentLoading />
      </>
    );
  if (
    !doctor.data ||
    (doctor.isError && !isTemporaryRequestError(doctor.error))
  )
    return (
      <>
        {back}
        <RequestProblem
          error={doctor.error}
          retry={() => {
            void doctor.refetch();
          }}
        />
      </>
    );
  const { data } = doctor;

  return (
    <>
      {back}
      {doctor.isError && (
        <RequestProblem
          error={doctor.error}
          retry={() => void doctor.refetch()}
        />
      )}
      <article className="rounded-xl border bg-card p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <AccountAvatar {...data} />
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-semibold tracking-tight">
              {data.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              {data.specialization.name}
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Badge variant="secondary">{data.qualification}</Badge>
          <Badge variant="outline">
            {data.experienceYears} years’ experience
          </Badge>
          <Badge variant="outline">
            <Clock aria-hidden /> {data.consultationDuration} minutes
          </Badge>
          <Badge variant="outline">{formatFee(data.consultationFee)}</Badge>
        </div>
        <h2 className="mt-6 font-semibold">About</h2>
        <p className="mt-2 max-w-2xl whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
          {data.biography || 'This doctor has not added a biography yet.'}
        </p>
      </article>
      <div className="mt-4 flex justify-end">
        <BookingDialog
          doctor={data}
          initiallyOpen={bookOnOpen}
          initialSlot={
            selected && slots.data
              ? { startAt: selected, zone: slots.data.timezone }
              : undefined
          }
        />
      </div>
      <section className="mt-5 rounded-xl border bg-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-semibold">
              <CalendarDays className="size-4 text-primary" aria-hidden />
              Upcoming availability
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Choose a clinic time to request an appointment.
            </p>
          </div>
          <CalendarField
            id="availability-start"
            label="Week starting"
            value={date}
            onChange={(value) => {
              setDate(value);
              setSelected('');
            }}
            timezone={slots.data?.timezone}
            disabled={!slots.data}
            min={slots.data ? clinicDay(slots.data.timezone) : undefined}
            max={
              slots.data
                ? addCalendarDays(clinicDay(slots.data.timezone), 90)
                : undefined
            }
          />
        </div>
        {!data.isAvailable && (
          <p className="mb-3 text-sm text-muted-foreground">
            This doctor is not accepting new appointments.
          </p>
        )}
        {slots.isPending && <ContentLoading />}
        {slots.isError && (
          <RequestProblem
            error={slots.error}
            retry={() => void slots.refetch()}
          />
        )}
        {slots.data && (
          <>
            <p className="mb-3 text-xs text-muted-foreground">
              Clinic timezone · {slots.data.timezone}
            </p>
            <SlotGrid
              slots={slots.data.scheduledSlots}
              zone={slots.data.timezone}
              selected={selected}
              onSelect={setSelected}
            />
            {selected && (
              <div className="mt-4">
                <BookingDialog
                  doctor={data}
                  initialSlot={{ startAt: selected, zone: slots.data.timezone }}
                />
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
