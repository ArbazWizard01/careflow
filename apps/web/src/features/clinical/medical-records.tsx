'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft, FileText, Pill, Printer } from 'lucide-react';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';

import {
  ContentLoading,
  EmptyState,
  RequestProblem,
  SectionHeading,
} from '@/components/shared/feedback';
import { TextField } from '@/components/shared/form-fields';
import { Button } from '@/components/ui/button';
import {
  appointmentTime,
  AppointmentRows,
} from '@/features/appointments/appointment-list';
import { Pagination } from '@/features/doctors/doctor-directory';
import { formatClinicDate } from '@/lib/clinic-format';
import { CLINICAL_KEYS, clinicalApi } from '@/services/clinical';
import { MedicationItems } from './clinical-summary';

export function MedicalHistory({ doctor = false }: { doctor?: boolean }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const deferred = useDeferredValue(search);
  const history = useQuery({
    queryKey: [
      ...CLINICAL_KEYS.history,
      doctor ? 'doctor' : 'patient',
      deferred,
      page,
    ],
    queryFn: ({ signal }) =>
      clinicalApi.history({ page, search: deferred }, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <SectionHeading
        title={doctor ? 'Treated patients' : 'Medical history'}
        illustration="records"
        description={
          doctor
            ? 'Completed consultations from your assigned appointments.'
            : 'Completed consultations and finalized prescriptions from your appointments.'
        }
      />
      <div className="mb-4 max-w-sm">
        <TextField
          id="history-search"
          label={doctor ? 'Search by patient' : 'Search by doctor'}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>
      {history.isPending ? (
        <ContentLoading />
      ) : history.isError ? (
        <RequestProblem
          error={history.error}
          retry={() => {
            void history.refetch();
          }}
        />
      ) : (
        <>
          {!history.data.items.length ? (
            <EmptyState title="No completed consultations found">
              Completed records will appear here after the doctor finalizes
              them.
            </EmptyState>
          ) : doctor ? (
            <AppointmentRows
              role="DOCTOR"
              items={history.data.items.map(({ appointment }) => appointment)}
            />
          ) : (
            <div className="grid gap-3">
              {history.data.items.map(({ appointment, consultation }) => (
                <article
                  key={appointment.id}
                  className="rounded-xl border bg-card p-4"
                >
                  <div className="flex flex-wrap justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words font-semibold">
                        {appointment.doctor.name}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        {appointmentTime(appointment)} · {appointment.timezone}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href={'/patient/appointments/' + appointment.id}>
                        <FileText aria-hidden /> View record
                      </Link>
                    </Button>
                  </div>
                  <p className="mt-3 line-clamp-3 break-words text-sm">
                    {consultation.diagnosis}
                  </p>
                  {consultation.treatmentPlan && (
                    <p className="mt-1 line-clamp-3 break-words text-sm text-muted-foreground">
                      {consultation.treatmentPlan}
                    </p>
                  )}
                  {consultation.followUpDate && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Follow-up · {consultation.followUpDate}
                    </p>
                  )}
                  {consultation.prescription && (
                    <Button asChild className="mt-3" size="sm" variant="ghost">
                      <Link
                        href={
                          '/patient/prescriptions/' +
                          consultation.prescription.id
                        }
                      >
                        <Pill aria-hidden /> Prescription
                      </Link>
                    </Button>
                  )}
                </article>
              ))}
            </div>
          )}
          <Pagination
            {...history.data}
            busy={history.isFetching}
            onPage={setPage}
          />
        </>
      )}
    </>
  );
}

export function PrescriptionList() {
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: [...CLINICAL_KEYS.prescriptions, page],
    queryFn: ({ signal }) => clinicalApi.prescriptions({ page }, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <SectionHeading
        title="Prescriptions"
        illustration="medicines"
        description="View or print the demonstration prescriptions issued by your care team."
      />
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
          {!list.data.items.length ? (
            <EmptyState title="No prescriptions yet">
              Finalized prescriptions will appear here.
            </EmptyState>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {list.data.items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <p className="break-words font-medium">
                      {item.appointment.doctor.name}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatClinicDate(
                        item.issuedAt,
                        item.appointment.timezone,
                        { dateStyle: 'medium' },
                      )}{' '}
                      · {item.items.length}{' '}
                      {item.items.length === 1 ? 'medication' : 'medications'}
                    </p>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link href={'/patient/prescriptions/' + item.id}>
                      View prescription
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Pagination {...list.data} busy={list.isFetching} onPage={setPage} />
        </>
      )}
    </>
  );
}

export function PrescriptionPage({ id }: { id: string }) {
  const result = useQuery({
    queryKey: [...CLINICAL_KEYS.prescriptions, id],
    queryFn: ({ signal }) => clinicalApi.prescription(id, signal),
  });
  return (
    <>
      <div className="mb-4 flex flex-wrap justify-between gap-3 print:hidden">
        <Button variant="ghost" asChild>
          <Link href="/patient/prescriptions">
            <ArrowLeft aria-hidden /> Prescriptions
          </Link>
        </Button>
        {result.data && (
          <Button onClick={() => window.print()}>
            <Printer aria-hidden /> Print or save as PDF
          </Button>
        )}
      </div>
      {result.isPending ? (
        <ContentLoading />
      ) : result.isError ? (
        <RequestProblem
          error={result.error}
          retry={() => {
            void result.refetch();
          }}
        />
      ) : (
        <article className="mx-auto max-w-3xl space-y-5 rounded-xl border bg-card p-5 shadow-sm sm:p-8 print:max-w-none print:border-0 print:bg-white print:p-0 print:text-black print:shadow-none">
          <header className="border-b pb-4">
            <p className="text-sm font-medium">
              CareFlow · Portfolio demonstration
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">
              Prescription
            </h1>
            <p className="mt-2 text-sm font-semibold text-destructive print:text-black">
              Demonstration only. Not valid for medical use.
            </p>
          </header>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-medium">Patient</dt>
              <dd>{result.data.appointment.patient.name}</dd>
            </div>
            <div>
              <dt className="font-medium">Issuing doctor</dt>
              <dd>
                {result.data.appointment.doctor.name} ·{' '}
                {result.data.appointment.doctor.specialization}
              </dd>
            </div>
            <div>
              <dt className="font-medium">Issued</dt>
              <dd>
                {formatClinicDate(
                  result.data.issuedAt,
                  result.data.appointment.timezone,
                  { dateStyle: 'medium', timeStyle: 'short' },
                )}{' '}
                · {result.data.appointment.timezone}
              </dd>
            </div>
          </dl>
          <section className="space-y-2">
            <h2 className="font-semibold">Medications</h2>
            <MedicationItems items={result.data.items} />
          </section>
          {result.data.instructions && (
            <section>
              <h2 className="font-semibold">Instructions</h2>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                {result.data.instructions}
              </p>
            </section>
          )}
        </article>
      )}
    </>
  );
}
