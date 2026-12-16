import {
  APPOINTMENT_STATUSES,
  SLOT_STATUSES,
  type AssistActionInput,
} from '@careflow/shared';
import { z } from 'zod';
import { secureClient } from '@/lib/api-client';

const status = z.enum(APPOINTMENT_STATUSES);
const doctor = z.object({
  id: z.uuid(),
  name: z.string(),
  specialization: z.string(),
  specialtySlug: z.string().optional(),
  qualification: z.string().optional(),
  experienceYears: z.number().int().optional(),
  consultationFee: z.string(),
  consultationDuration: z.number(),
  avatarUrl: z.string().nullable(),
  isAvailable: z.boolean().optional(),
});
const period = z.enum(['ALL', 'MORNING', 'AFTERNOON', 'EVENING']);
const slot = z.object({ startAt: z.iso.datetime(), endAt: z.iso.datetime() });
const appointment = slot.extend({
  id: z.uuid(),
  doctorId: z.uuid(),
  doctor: z.string(),
  timezone: z.string(),
  status,
});
const link = z.enum([
  '/patient/doctors',
  '/patient/appointments',
  '/patient/history',
  '/patient/prescriptions',
  '/patient/profile',
]);
const block = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('doctors'),
    items: z.array(doctor),
    date: z.iso.date().nullable(),
    period,
  }),
  z.object({
    kind: z.literal('slots'),
    doctor,
    timezone: z.string(),
    date: z.iso.date(),
    slots: z.array(slot.extend({ status: z.enum(SLOT_STATUSES).optional() })),
    appointmentId: z.uuid().optional(),
  }),
  z.object({
    kind: z.literal('appointments'),
    items: z.array(appointment),
    intent: z.enum(['VIEW', 'RESCHEDULE', 'CANCEL']),
  }),
  z.object({ kind: z.literal('specializations'), names: z.array(z.string()) }),
  z.object({ kind: z.literal('link'), href: link, label: z.string() }),
]);
const message = z.object({
  id: z.uuid(),
  requestId: z.uuid().optional(),
  role: z.enum(['USER', 'ASSISTANT']),
  text: z.string(),
  blocks: z.array(block),
  createdAt: z.iso.datetime(),
});
const thread = z.object({
  id: z.uuid(),
  title: z.string(),
  updatedAt: z.iso.datetime(),
});
const usage = z.object({
  limit: z.number().int().positive(),
  used: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
  resetAt: z.iso.datetime(),
  available: z.boolean(),
  timezone: z.string(),
  today: z.iso.date(),
  maxMessageLength: z.number().int().positive(),
  emergency: z.object({ number: z.string(), region: z.string() }).nullable(),
});
const action = slot.extend({
  id: z.uuid(),
  type: z.enum(['BOOK', 'RESCHEDULE', 'CANCEL']),
  state: z.enum(['PENDING', 'EXPIRED', 'SUCCEEDED']),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  doctor,
  timezone: z.string(),
  reason: z.string().nullable(),
  result: z.object({ appointmentId: z.uuid(), status }).nullable(),
});
const prefix = '/care-assist';
const conversations = prefix + '/conversations';
const actions = prefix + '/actions';
const item = (base: string, id: string) => base + '/' + encodeURIComponent(id);

export const ASSIST_KEYS = {
  usage: ['care-assist', 'usage'] as const,
  threads: ['care-assist', 'threads'] as const,
  thread: (id: string) => ['care-assist', 'threads', id] as const,
  slots: ['care-assist', 'slots'] as const,
};

export const careAssist = {
  async usage(signal?: AbortSignal) {
    return usage.parse(
      (await secureClient.get<unknown>(prefix + '/usage', { signal })).data,
    );
  },
  async threads(signal?: AbortSignal) {
    return z
      .array(thread)
      .parse((await secureClient.get<unknown>(conversations, { signal })).data);
  },
  async create() {
    return thread.parse((await secureClient.post<unknown>(conversations)).data);
  },
  async thread(id: string, signal?: AbortSignal) {
    return thread
      .extend({ messages: z.array(message) })
      .parse(
        (await secureClient.get<unknown>(item(conversations, id), { signal }))
          .data,
      );
  },
  async remove(id: string) {
    await secureClient.delete(item(conversations, id));
  },
  async rename(id: string, title: string) {
    return thread.parse(
      (await secureClient.patch<unknown>(item(conversations, id), { title }))
        .data,
    );
  },
  async send(id: string, requestId: string, text: string) {
    return z
      .object({ messages: z.array(message), usage })
      .parse(
        (
          await secureClient.post<unknown>(
            item(conversations, id) + '/messages',
            { requestId, text },
            { timeout: 65000 },
          )
        ).data,
      );
  },
  async slots(
    id: string,
    date: string,
    appointmentId?: string,
    signal?: AbortSignal,
  ) {
    return z
      .object({ text: z.string(), blocks: z.array(block) })
      .parse(
        (
          await secureClient.get<unknown>(
            item(prefix + '/doctors', id) + '/slots',
            { params: { date, appointmentId }, signal },
          )
        ).data,
      );
  },
  async prepare(requestId: string, input: AssistActionInput) {
    return action.parse(
      (await secureClient.post<unknown>(actions, { requestId, action: input }))
        .data,
    );
  },
  async action(id: string) {
    return action.parse(
      (await secureClient.get<unknown>(item(actions, id))).data,
    );
  },
  async confirm(id: string) {
    return action.parse(
      (await secureClient.post<unknown>(item(actions, id) + '/confirm', {}))
        .data,
    );
  },
};
