'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, Search } from 'lucide-react';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';

import { AccountAvatar } from '@/components/layouts/dashboard-shell';
import {
  ContentLoading,
  EmptyState,
  RequestProblem,
  SectionHeading,
} from '@/components/shared/feedback';
import { ChoiceField } from '@/components/shared/clinic-fields';
import { TextField } from '@/components/shared/form-fields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BookingDialog } from '@/features/appointments/booking-dialog';
import { formatFee } from '@/lib/clinic-format';
import { CLINIC_KEYS, clinicApi } from '@/services/clinic';

export function Pagination({
  page,
  limit,
  total,
  onPage,
  busy,
}: {
  page: number;
  limit: number;
  total: number;
  onPage: (page: number) => void;
  busy: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages === 1 && page === 1) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1 || busy}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPage(page + 1)}
          disabled={page >= pages || busy}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export function DoctorDirectory() {
  const [filters, setFilters] = useState({
    search: '',
    specialization: '',
    available: false,
    page: 1,
  });
  const deferred = useDeferredValue(filters);
  const doctors = useQuery({
    queryKey: [...CLINIC_KEYS.doctors, deferred],
    queryFn: ({ signal }) =>
      clinicApi.doctorList(
        {
          ...deferred,
          specialization: deferred.specialization || undefined,
          available: deferred.available || undefined,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  });
  const specializations = useQuery({
    queryKey: CLINIC_KEYS.specializations,
    queryFn: ({ signal }) => clinicApi.specializations(signal),
  });

  return (
    <>
      <SectionHeading
        title="Find doctors"
        illustration="team"
        description="Browse the clinic’s care team and preview upcoming appointment times."
      />
      <div className="mb-5 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] sm:items-end">
        <TextField
          id="doctor-search"
          label="Doctor name"
          placeholder="Search by name"
          value={filters.search}
          onChange={(event) =>
            setFilters({ ...filters, search: event.target.value, page: 1 })
          }
        />
        <ChoiceField
          id="doctor-specialization"
          label="Specialization"
          value={filters.specialization}
          disabled={specializations.isPending}
          onChange={(value) =>
            setFilters({ ...filters, specialization: value, page: 1 })
          }
          options={[
            { value: '', label: 'All specializations' },
            ...(specializations.data ?? []).map(({ slug, name }) => ({
              value: slug,
              label: name,
            })),
          ]}
        />
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.available}
            onChange={(event) =>
              setFilters({
                ...filters,
                available: event.target.checked,
                page: 1,
              })
            }
          />
          Available doctors only
        </label>
      </div>
      {specializations.isError && (
        <div className="mb-4">
          <RequestProblem
            error={specializations.error}
            retry={() => {
              void specializations.refetch();
            }}
          />
        </div>
      )}
      {doctors.isPending && <ContentLoading />}
      {doctors.isError && (
        <RequestProblem
          error={doctors.error}
          retry={() => {
            void doctors.refetch();
          }}
        />
      )}
      {doctors.data && (
        <>
          <p
            className="mb-3 flex items-center gap-2 text-sm text-muted-foreground"
            aria-live="polite"
          >
            <Search className="size-4" aria-hidden />
            {doctors.data.total}{' '}
            {doctors.data.total === 1 ? 'doctor' : 'doctors'}
          </p>
          {doctors.data.items.length === 0 ? (
            <EmptyState title="No doctors match your search">
              Try another name or clear the filters.
            </EmptyState>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {doctors.data.items.map((doctor) => (
                <article
                  key={doctor.id}
                  className="flex flex-col rounded-xl border bg-card p-5"
                >
                  <div className="flex items-start gap-3">
                    <AccountAvatar {...doctor} />
                    <div className="min-w-0">
                      <h2 className="break-words font-semibold">
                        {doctor.name}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        {doctor.specialization.name}
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-sm text-muted-foreground">
                    {doctor.qualification} · {doctor.experienceYears} years’
                    experience
                  </p>
                  <div className="my-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge
                      variant={doctor.isAvailable ? 'secondary' : 'outline'}
                    >
                      {doctor.isAvailable
                        ? 'Accepting appointments'
                        : 'Unavailable'}
                    </Badge>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" aria-hidden />
                      {doctor.consultationDuration} min
                    </span>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-4">
                    <span className="text-sm font-semibold">
                      {formatFee(doctor.consultationFee)}
                    </span>
                    <Button asChild variant="outline" size="sm">
                      <Link href={'/patient/doctors/' + doctor.id}>
                        View profile <ArrowRight aria-hidden />
                      </Link>
                    </Button>
                  </div>
                  <div className="mt-3">
                    <BookingDialog doctor={doctor} />
                  </div>
                </article>
              ))}
            </div>
          )}
          <Pagination
            {...doctors.data}
            busy={doctors.isFetching}
            onPage={(page) => setFilters({ ...filters, page })}
          />
        </>
      )}
    </>
  );
}
