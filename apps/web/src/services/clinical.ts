import {
  APPOINTMENT_STATUSES,
  type AppointmentFilters,
  type ConsultationDraft,
  type DoctorStatusChange,
  type NewAppointment,
} from '@careflow/shared';
import { z } from 'zod';

import { secureClient } from '@/lib/api-client';

const person = z.object({ name: z.string(), avatarUrl: z.string().nullable() });
const dateTime = z.iso.datetime({ offset: true });
const appointment = z.object({
  id: z.uuid(),
  startAt: dateTime,
  endAt: dateTime,
  status: z.enum(APPOINTMENT_STATUSES),
  reason: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  createdAt: dateTime,
  consultationStartedAt: dateTime.nullable(),
  cancelledAt: dateTime.nullable(),
  noShowAt: dateTime.nullable(),
  completedAt: dateTime.nullable(),
  doctor: person.extend({ id: z.uuid(), specialization: z.string() }),
  patient: person,
  timezone: z.string(),
});
const medication = z.object({
  medicationName: z.string(),
  dosage: z.string(),
  frequency: z.string(),
  duration: z.string(),
  instructions: z.string().nullable(),
});
const prescription = z.object({
  id: z.uuid(),
  instructions: z.string().nullable(),
  issuedAt: dateTime.nullable(),
  items: z.array(medication),
});
const consultation = z.object({
  id: z.uuid(),
  finalized: z.boolean(),
  symptoms: z.string(),
  diagnosis: z.string(),
  clinicalNotes: z.string().nullable().optional(),
  treatmentPlan: z.string().nullable(),
  followUpDate: z.iso.date().nullable(),
  prescription: prescription.nullable(),
});
const record = z.object({ appointment, consultation });
const issuedPrescription = prescription.extend({
  issuedAt: dateTime,
  appointment,
});
const count = z.number().int().nonnegative();
const counts = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('PATIENT'),
    upcoming: count,
    activeConsultations: count,
    completed: count,
    prescriptions: count,
  }),
  z.object({
    role: z.literal('DOCTOR'),
    today: count,
    pending: count,
    activeConsultations: count,
    completed: count,
  }),
  z.object({
    role: z.literal('ADMIN'),
    patients: count,
    doctors: count,
    total: count,
    today: count,
    pending: count,
    completed: count,
    cancelled: count,
  }),
]);

function page<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    page: count,
    limit: z.number().int().positive(),
    total: count,
  });
}

function path(route: string, id: string) {
  return route + '/' + encodeURIComponent(id);
}

export const CLINICAL_KEYS = {
  appointments: ['appointments'] as const,
  consultation: ['consultation'] as const,
  counts: ['dashboard-counts'] as const,
  history: ['medical-history'] as const,
  prescriptions: ['prescriptions'] as const,
};

export const clinicalApi = {
  async startConsultation(id: string) {
    return appointment.parse(
      (
        await secureClient.post<unknown>(
          path('/appointments', id) + '/consultation/start',
        )
      ).data,
    );
  },
  async statusDistribution(signal?: AbortSignal) {
    return z
      .array(z.object({ status: z.enum(APPOINTMENT_STATUSES), count }))
      .parse(
        (
          await secureClient.get<unknown>('/dashboard/appointment-statuses', {
            signal,
          })
        ).data,
      );
  },
  async appointments(
    filters: AppointmentFilters,
    admin: boolean,
    signal?: AbortSignal,
  ) {
    return page(appointment).parse(
      (
        await secureClient.get<unknown>(
          admin ? '/admin/appointments' : '/appointments',
          { params: filters, signal },
        )
      ).data,
    );
  },
  async appointment(id: string, signal?: AbortSignal) {
    return appointment.parse(
      (await secureClient.get<unknown>(path('/appointments', id), { signal }))
        .data,
    );
  },
  async book(input: NewAppointment) {
    return appointment.parse(
      (await secureClient.post<unknown>('/appointments', input)).data,
    );
  },
  async reschedule(id: string, startAt: string) {
    return appointment.parse(
      (
        await secureClient.patch<unknown>(
          path('/appointments', id) + '/reschedule',
          { startAt },
        )
      ).data,
    );
  },
  async cancel(id: string, reason: string) {
    return appointment.parse(
      (
        await secureClient.patch<unknown>(
          path('/appointments', id) + '/cancel',
          { reason },
        )
      ).data,
    );
  },
  async status(id: string, status: DoctorStatusChange) {
    return appointment.parse(
      (
        await secureClient.patch<unknown>(
          path('/appointments', id) + '/status',
          { status },
        )
      ).data,
    );
  },
  async consultation(id: string, signal?: AbortSignal) {
    return consultation.parse(
      (
        await secureClient.get<unknown>(
          path('/appointments', id) + '/consultation',
          { signal },
        )
      ).data,
    );
  },
  async saveConsultation(id: string, input: ConsultationDraft) {
    return consultation.parse(
      (
        await secureClient.put<unknown>(
          path('/appointments', id) + '/consultation',
          input,
        )
      ).data,
    );
  },
  async history(
    params: { page?: number; limit?: number; search?: string },
    signal?: AbortSignal,
  ) {
    return page(record).parse(
      (await secureClient.get<unknown>('/medical-history', { params, signal }))
        .data,
    );
  },
  async prescriptions(
    params: { page?: number; limit?: number },
    signal?: AbortSignal,
  ) {
    return page(issuedPrescription).parse(
      (await secureClient.get<unknown>('/prescriptions', { params, signal }))
        .data,
    );
  },
  async prescription(id: string, signal?: AbortSignal) {
    return issuedPrescription.parse(
      (await secureClient.get<unknown>(path('/prescriptions', id), { signal }))
        .data,
    );
  },
  async counts(signal?: AbortSignal) {
    return counts.parse(
      (await secureClient.get<unknown>('/dashboard/counts', { signal })).data,
    );
  },
};
