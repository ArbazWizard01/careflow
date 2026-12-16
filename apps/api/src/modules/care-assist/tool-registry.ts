import { Injectable } from '@nestjs/common';
import { appointmentWorkflow } from '@careflow/shared';
import type {
  Appointment,
  AssistAppointment,
  AssistBlock,
  AssistDoctor,
  AssistPartOfDay,
  DoctorDetails,
} from '@careflow/shared';
import type { FunctionCall, FunctionDeclaration } from '@google/genai' with {
  'resolution-mode': 'import',
};
import { z } from 'zod';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { PublicHttpException } from '../../common/filters/http-exception-filter';
import { AppointmentService } from '../appointments/appointment-service';
import { AvailabilityService } from '../availability/availability-service';
import { DoctorService } from '../doctors/doctor-service';
import { SpecializationService } from '../specializations/specialization-module';
import { EDUCATION_TOPICS } from './assist-policy';
import type { DirectoryNavigation } from './doctor-navigation';
import { AssistConfig } from './assist-config';
import { assistRelativeDate } from './usage-service';

const period = z.enum(['ALL', 'MORNING', 'AFTERNOON', 'EVENING']);
const date = z.string().regex(/^(today|tomorrow|\d{4}-\d{2}-\d{2})$/);
const doctorId = z.uuid();
const nav = {
  doctors: { href: '/patient/doctors', label: 'Find doctors' },
  appointments: { href: '/patient/appointments', label: 'My appointments' },
  history: { href: '/patient/history', label: 'Medical history' },
  prescriptions: { href: '/patient/prescriptions', label: 'Prescriptions' },
  profile: { href: '/patient/profile', label: 'My profile' },
} as const;

const schemas = {
  respond: z.strictObject({
    kind: z.enum(['education', 'greeting', 'clarify', 'decline', 'urgent']),
    text: z.string().trim().min(1).max(1500).optional(),
    topic: z.enum(EDUCATION_TOPICS).optional(),
  }),
  search_doctors: z.strictObject({
    name: z.string().trim().min(1).max(80).optional(),
    specialization: z
      .string()
      .regex(/^[a-z0-9-]{1,70}$/)
      .optional(),
    date: date.optional(),
    period: period.optional(),
  }),
  list_specializations: z.strictObject({}),
  doctor_details: z.strictObject({ doctorId }),
  consultation_fee: z.strictObject({ doctorId }),
  available_slots: z.strictObject({
    doctorId,
    date,
    period: period.optional(),
  }),
  my_appointments: z.strictObject({}),
  next_appointment: z.strictObject({}),
  navigation: z.strictObject({
    page: z.enum([
      'doctors',
      'appointments',
      'history',
      'prescriptions',
      'profile',
    ]),
  }),
  prepare_booking: z.strictObject({
    doctorId,
    date,
    period: period.optional(),
  }),
  prepare_reschedule: z.strictObject({
    appointmentId: z.uuid().optional(),
    date: date.optional(),
  }),
  prepare_cancellation: z.strictObject({ appointmentId: z.uuid().optional() }),
};

const descriptions: Record<keyof typeof schemas, string> = {
  respond:
    'Reply with general education, a simple greeting, clarification, scope decline, or urgent guidance. Clinical diagnoses or instructions are prohibited.',
  search_doctors:
    'Find doctors by public name or specialization slug, optionally retaining the requested clinic date and part of day.',
  list_specializations: 'Show public specializations.',
  doctor_details:
    'Show public details for a doctor ID supplied by the application.',
  consultation_fee: 'Display the actual fee for a public doctor ID.',
  available_slots: 'Show published slots for a doctor and clinic date.',
  my_appointments:
    'Show the authenticated patient’s own upcoming appointments.',
  next_appointment: 'Show only the authenticated patient’s next appointment.',
  navigation:
    'Show an approved CareFlow workspace link, including medical history or prescriptions without exposing their contents.',
  prepare_booking:
    'Display a clinician’s actual slots and a review form. It cannot book. Do not invent doctor IDs.',
  prepare_reschedule:
    'Show the user’s own rescheduling options. Do not invent appointment IDs.',
  prepare_cancellation:
    'Show the user’s own cancellation options. This cannot cancel.',
};

export const ASSIST_TOOLS: FunctionDeclaration[] = (
  Object.keys(schemas) as (keyof typeof schemas)[]
).map((name) => {
  const schema = z.toJSONSchema(schemas[name]);
  delete schema.$schema;
  return {
    name,
    description: descriptions[name],
    parametersJsonSchema: schema,
  };
});

export class InvalidToolArguments extends Error {}

export function validAssistCalls(calls: FunctionCall[], limit: number) {
  return (
    calls.length > 0 &&
    calls.length <= limit &&
    calls.every((call) => {
      if (!call.name || !Object.hasOwn(schemas, call.name)) return false;
      if (call.name === 'respond' && calls.length !== 1) return false;
      if (call.name === 'respond') {
        const result = schemas.respond.safeParse(call.args ?? {});
        return (
          result.success &&
          (result.data.kind !== 'education' ||
            !!(result.data.text || result.data.topic))
        );
      }
      return schemas[call.name as keyof typeof schemas].safeParse(
        call.args ?? {},
      ).success;
    })
  );
}

function doctorView({
  id,
  name,
  specialization,
  consultationFee,
  consultationDuration,
  avatarUrl,
  isAvailable,
  qualification,
  experienceYears,
}: DoctorDetails): AssistDoctor {
  return {
    id,
    name,
    specialization: specialization.name,
    specialtySlug: specialization.slug,
    qualification,
    experienceYears,
    consultationFee,
    consultationDuration,
    avatarUrl,
    isAvailable,
  };
}

function appointmentView({
  id,
  doctor,
  startAt,
  endAt,
  status,
  timezone,
}: Appointment): AssistAppointment {
  return {
    id,
    doctorId: doctor.id,
    doctor: doctor.name,
    startAt,
    endAt,
    status,
    timezone,
  };
}

function verified<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new InvalidToolArguments();
  return result.data;
}

export interface AssistToolResult {
  text: string;
  blocks: AssistBlock[];
  topic?: (typeof EDUCATION_TOPICS)[number];
  replyKind?: 'education' | 'greeting' | 'clarify' | 'decline' | 'urgent';
}

@Injectable()
export class ToolRegistry {
  constructor(
    private readonly doctors: DoctorService,
    private readonly availability: AvailabilityService,
    private readonly appointments: AppointmentService,
    private readonly specials: SpecializationService,
    private readonly config: AssistConfig,
  ) {}

  async slots(
    id: string,
    day: string,
    part: AssistPartOfDay = 'ALL',
    appointmentId?: string,
  ): Promise<AssistToolResult> {
    const resolved = assistRelativeDate(day, this.config.timezone);
    const [doctor, result] = await Promise.all([
      this.doctors.publicDetails(id),
      this.availability.slots(id, { from: resolved, days: 1 }),
    ]);
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: result.timezone,
      hour: '2-digit',
      hourCycle: 'h23',
    });
    const slots = result.scheduledSlots.filter(({ startAt }) => {
      if (part === 'ALL') return true;
      const hour = Number(clock.format(new Date(startAt)));
      return part === 'MORNING'
        ? hour < 12
        : part === 'AFTERNOON'
          ? hour >= 12 && hour < 17
          : hour >= 17;
    });
    return {
      text: slots.some(({ status }) => status === 'AVAILABLE')
        ? 'Choose a time to review the appointment details.'
        : 'There are no slots for this selection. Try a different date or doctor.',
      blocks: [
        {
          kind: 'slots',
          doctor: doctorView(doctor),
          date: resolved,
          timezone: result.timezone,
          slots,
          appointmentId,
        },
      ],
    };
  }

  async search(
    input: z.infer<typeof schemas.search_doctors>,
    autoSelect = false,
  ): Promise<AssistToolResult> {
    const { items } = await this.doctors.list(
      {
        search: input.name,
        specialization: input.specialization,
        available: true,
        limit: 6,
      },
      false,
    );
    if (
      items.length === 1 &&
      input.date &&
      autoSelect &&
      this.config.toolCalls > 1
    ) {
      return this.slots(items[0].id, input.date, input.period);
    }
    const day = input.date
      ? assistRelativeDate(input.date, this.config.timezone)
      : null;
    return {
      text:
        items.length > 1
          ? 'Several doctors match. Choose the doctor you’d like to see.'
          : items.length
            ? 'Choose the doctor to view availability.'
            : 'No available doctors matched. Try another name or browse the directory.',
      blocks: items.length
        ? [
            {
              kind: 'doctors',
              items: items.map(doctorView),
              date: day,
              period: input.period ?? 'ALL',
            },
          ]
        : [{ kind: 'link', ...nav.doctors }],
    };
  }

  async navigate(
    request: DirectoryNavigation,
    input: string,
    previous: AssistBlock | undefined,
  ): Promise<AssistToolResult> {
    const saved =
      previous?.kind === 'doctors'
        ? previous.items
        : previous?.kind === 'slots'
          ? [previous.doctor]
          : [];
    const normalized = input.toLowerCase();
    const matching = saved.filter(({ name }) =>
      name
        .toLowerCase()
        .replace(/^dr\.?\s+/, '')
        .split(/\s+/)
        .filter((part) => part.length > 2 && part !== 'demo')
        .some((part) => normalized.split(/[^\p{L}]+/u).includes(part)),
    );
    const named = matching.length === 1 ? matching[0] : undefined;
    const ordinal = ['first', 'second', 'third'].findIndex((word) =>
      new RegExp('\\b' + word + '\\b', 'i').test(input),
    );
    const selected =
      named ??
      (ordinal >= 0 ? saved[ordinal] : undefined) ??
      (saved.length === 1 ? saved[0] : undefined);
    const previousSpecialty =
      selected?.specialtySlug ?? saved[0]?.specialtySlug;
    const specialty =
      request.type === 'specialty'
        ? request.slug
        : (previousSpecialty ??
          (saved.length
            ? (
                await this.doctors.directoryCandidates({
                  ids: saved.map(({ id }) => id),
                })
              )[0]?.specialization.slug
            : undefined));
    const targeted = ['profile', 'slots', 'book'].includes(request.goal);
    if (
      request.type === 'reference' &&
      !selected &&
      !targeted &&
      new Set(saved.map(({ specialization }) => specialization)).size > 1
    )
      return {
        text: 'Which specialty or clinician from the results should I use?',
        blocks: [],
      };
    const ids =
      request.type === 'reference' && targeted
        ? selected
          ? [selected.id]
          : saved.map(({ id }) => id)
        : undefined;
    const label =
      request.type === 'specialty'
        ? request.label
        : (selected?.specialization ?? saved[0]?.specialization);
    if (!specialty && !ids?.length)
      return {
        text: 'Which general concern or specialty would you like me to look up?',
        blocks: [],
      };

    let items = await this.doctors.directoryCandidates({
      specialty: ids ? undefined : specialty,
      ids,
      exclude:
        request.goal === 'another'
          ? selected
            ? [selected.id]
            : saved.map(({ id }) => id)
          : undefined,
      cheapest: request.goal === 'cheapest',
    });
    let introduction = request.type === 'specialty' ? request.guidance : '';
    if (
      !items.length &&
      request.type === 'specialty' &&
      request.primaryCareAlternative &&
      request.goal === 'recommend'
    ) {
      items = await this.doctors.directoryCandidates({
        specialty: 'general-medicine',
      });
      if (items.length)
        introduction =
          label +
          ' is not currently available in this clinic. For a non-urgent concern, a general physician can assess it and help arrange a referral when appropriate.';
    }
    if (!items.length) {
      return {
        text: ids?.length
          ? 'The previously shown clinician is not currently accepting appointments. You can browse the directory for other options.'
          : request.goal === 'another'
            ? 'I could not find another accepting clinician in the same specialty. You can review the directory or ask your care team about options elsewhere.'
            : label +
              ' is not currently available in this clinic directory. Consider contacting an appropriate clinician or service elsewhere.',
        blocks: [{ kind: 'link', ...nav.doctors }],
      };
    }
    const day = request.day
      ? assistRelativeDate(request.day, this.config.timezone)
      : null;
    if (
      (request.goal === 'slots' || request.goal === 'book') &&
      items.length === 1
    )
      return this.slots(items[0].id, day ?? 'today', request.part);
    if (day && request.goal === 'slots' && items.length > 1) {
      const options = await Promise.all(
        items.map(async (item) => {
          const times = await this.slots(item.id, day, request.part);
          return times.blocks.some(
            (block) =>
              block.kind === 'slots' &&
              block.slots.some(({ status }) => status === 'AVAILABLE'),
          )
            ? item
            : undefined;
        }),
      );
      items = options.filter((item): item is DoctorDetails => !!item);
      if (!items.length)
        return {
          text: 'I did not find an open time among the matching schedules I checked. Try another date or use the directory.',
          blocks: [{ kind: 'link', ...nav.doctors }],
        };
    }
    const instruction =
      request.goal === 'cheapest'
        ? 'This is the lowest currently listed consultation fee among accepting doctors in the matching specialty.'
        : request.goal === 'profile'
          ? items.length === 1
            ? 'Open the doctor’s profile for more details.'
            : 'Which doctor’s profile would you like to see?'
          : request.goal === 'book'
            ? 'Choose a doctor to see available times and review an appointment request.'
            : 'Review the matching profiles or check available times.';
    return {
      text: [introduction, instruction].filter(Boolean).join('\n\n'),
      blocks: [
        {
          kind: 'doctors',
          items: items.slice(0, 6).map(doctorView),
          date: day,
          period: request.part,
        },
      ],
    };
  }

  async upcoming(
    user: AuthenticatedUser,
    intent: 'VIEW' | 'RESCHEDULE' | 'CANCEL',
    limit = 6,
    id?: string,
  ): Promise<AssistToolResult> {
    const items = id
      ? [await this.appointments.detail(user, id)]
      : (await this.appointments.list(user, { view: 'upcoming', limit })).items;
    const open = items.filter(
      ({ status, startAt, consultationStartedAt }) =>
        appointmentWorkflow(
          status,
          Date.parse(startAt),
          Boolean(consultationStartedAt),
          Date.now(),
        ).canReschedule,
    );
    return {
      text: open.length
        ? intent === 'VIEW'
          ? 'Here are your upcoming appointments.'
          : 'Choose the appointment to review the change.'
        : 'You have no upcoming appointments available for this request.',
      blocks: open.length
        ? [{ kind: 'appointments', items: open.map(appointmentView), intent }]
        : [{ kind: 'link', ...nav.appointments }],
    };
  }

  async run(
    user: AuthenticatedUser,
    name: string,
    arguments_: unknown,
  ): Promise<AssistToolResult> {
    if (user.role !== 'PATIENT')
      throw new PublicHttpException('Patient access is required.', 403);
    const args = arguments_ ?? {};
    switch (name) {
      case 'respond': {
        const { text, kind, topic } = verified(schemas.respond, args);
        return { text: text ?? '', blocks: [], replyKind: kind, topic };
      }
      case 'search_doctors':
        return this.search(verified(schemas.search_doctors, args));
      case 'list_specializations': {
        verified(schemas.list_specializations, args);
        return {
          text: 'These specializations are available in the clinic directory.',
          blocks: [
            {
              kind: 'specializations',
              names: (await this.specials.list())
                .slice(0, 24)
                .map(({ name }) => name),
            },
          ],
        };
      }
      case 'doctor_details':
      case 'consultation_fee': {
        const { doctorId: id } = verified(schemas.doctor_details, args);
        return {
          text: 'Here are the current public clinic details.',
          blocks: [
            {
              kind: 'doctors',
              items: [doctorView(await this.doctors.publicDetails(id))],
              date: null,
              period: 'ALL',
            },
          ],
        };
      }
      case 'prepare_booking':
      case 'available_slots': {
        const {
          doctorId: id,
          date: day,
          period: part,
        } = verified(schemas.available_slots, args);
        return this.slots(id, day, part);
      }
      case 'my_appointments':
      case 'next_appointment':
        verified(schemas.my_appointments, args);
        return this.upcoming(user, 'VIEW', name === 'next_appointment' ? 1 : 6);
      case 'navigation': {
        const { page } = verified(schemas.navigation, args);
        return {
          text: 'Open this page in your patient workspace.',
          blocks: [{ kind: 'link', ...nav[page] }],
        };
      }
      case 'prepare_reschedule': {
        const { appointmentId, date: day } = verified(
          schemas.prepare_reschedule,
          args,
        );
        if (appointmentId && day) {
          const appointment = await this.appointments.detail(
            user,
            appointmentId,
          );
          if (
            !['PENDING', 'CONFIRMED'].includes(appointment.status) ||
            Date.parse(appointment.startAt) <= Date.now()
          ) {
            throw new PublicHttpException(
              'This appointment cannot be rescheduled.',
              409,
            );
          }
          return this.slots(appointment.doctor.id, day, 'ALL', appointmentId);
        }
        return this.upcoming(user, 'RESCHEDULE', 6, appointmentId);
      }
      case 'prepare_cancellation':
        return this.upcoming(
          user,
          'CANCEL',
          6,
          verified(schemas.prepare_cancellation, args).appointmentId,
        );
      default:
        throw new InvalidToolArguments();
    }
  }

  async quick(
    user: AuthenticatedUser,
    message: string,
  ): Promise<AssistToolResult | undefined> {
    const text = message.trim();
    if (
      /^(?:please\s+)?(?:show (?:me )?|list )(?:the |your )?(?:clinic |medical )?specialt(?:ies|izations)[.!?]*$/i.test(
        text,
      )
    )
      return this.run(user, 'list_specializations', {});
    if (
      /^(?:show (?:me )?)?(?:my )?(?:upcoming|next) appointment(?:s)?[.!?]*$/i.test(
        text,
      )
    ) {
      return this.upcoming(user, 'VIEW', /\bnext\b/i.test(text) ? 1 : 6);
    }
    if (
      /^(?:please\s+)?(?:cancel|reschedule) (?:my|an?|the) appointment[.!?]*$/i.test(
        text,
      )
    ) {
      return this.upcoming(
        user,
        /^cancel|please cancel/i.test(text) ? 'CANCEL' : 'RESCHEDULE',
      );
    }
    if (/^(?:find an available doctor|book an appointment)[.!?]*$/i.test(text))
      return this.search({});
    const booking = text.match(
      /^(?:please\s+)?(?:book|schedule)\s+(?:me\s+)?(?:an?\s+)?appointment\s+with\s+(.+?)\s+(today|tomorrow|\d{4}-\d{2}-\d{2})(?:\s+(?:in the\s+)?(morning|afternoon|evening))?[.!?]*$/i,
    );
    if (booking) {
      return this.search(
        verified(schemas.search_doctors, {
          name: booking[1].replace(/^Dr\.?\s+/i, ''),
          date: booking[2].toLowerCase(),
          period: booking[3]?.toUpperCase() ?? 'ALL',
        }),
        true,
      );
    }
  }
}
