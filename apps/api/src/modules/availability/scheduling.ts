import { PublicHttpException } from '../../common/filters/http-exception-filter';
import { Temporal } from '@js-temporal/polyfill';
import type { SlotStatus } from '@careflow/shared';

import type { Prisma } from '../../generated/prisma/client';

export const BLOCKING_STATUSES = ['PENDING', 'CONFIRMED'] as const;

export type Period = {
  dayOfWeek: number;
  startTime: number;
  endTime: number;
  isActive: boolean;
};
export type Interval = { startAt: Date; endAt: Date };

export function overlaps(a: Interval, b: Interval) {
  return a.startAt < b.endAt && b.startAt < a.endAt;
}

export function validatePeriod(candidate: Period, others: Period[]) {
  const { dayOfWeek, startTime, endTime, isActive } = candidate;
  if (
    ![dayOfWeek, startTime, endTime].every(Number.isInteger) ||
    dayOfWeek < 1 ||
    dayOfWeek > 7 ||
    startTime < 0 ||
    endTime > 1440 ||
    startTime >= endTime
  ) {
    throw new PublicHttpException(
      'Use a weekday from 1 to 7 and a valid working period.',
      400,
    );
  }
  if (
    isActive &&
    others.some(
      (other) =>
        other.isActive &&
        other.dayOfWeek === dayOfWeek &&
        other.startTime < endTime &&
        other.endTime > startTime,
    )
  ) {
    throw new PublicHttpException(
      'This working period overlaps another period.',
      409,
    );
  }
}

export function clinicDate(now: Date, timezone: string) {
  return Temporal.Instant.fromEpochMilliseconds(now.getTime())
    .toZonedDateTimeISO(timezone)
    .toPlainDate();
}

export function parseClinicInstant(value: string, timezone: string) {
  try {
    if (
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(value)
    ) {
      const local = Temporal.PlainDateTime.from(value, { overflow: 'reject' });
      return new Date(
        local.toZonedDateTime(timezone, { disambiguation: 'reject' })
          .epochMilliseconds,
      );
    }
    return new Date(Temporal.Instant.from(value).epochMilliseconds);
  } catch {
    throw new PublicHttpException(
      'Use an unambiguous clinic date and time.',
      400,
    );
  }
}

function localAt(date: Temporal.PlainDate, minute: number, timezone: string) {
  try {
    return date
      .toPlainDateTime()
      .add({ minutes: minute })
      .toZonedDateTime(timezone, { disambiguation: 'reject' })
      .epochMilliseconds;
  } catch {
    return undefined;
  }
}

function dailySlots(
  date: Temporal.PlainDate,
  periods: Period[],
  duration: number,
  timezone: string,
) {
  const slots: Interval[] = [];
  for (const period of periods) {
    if (!period.isActive || period.dayOfWeek !== date.dayOfWeek) continue;
    for (
      let minute = period.startTime;
      minute + duration <= period.endTime;
      minute += duration
    ) {
      const start = localAt(date, minute, timezone);
      const end = localAt(date, minute + duration, timezone);
      if (
        start !== undefined &&
        end !== undefined &&
        end - start === duration * 60_000
      ) {
        slots.push({ startAt: new Date(start), endAt: new Date(end) });
      }
    }
  }
  return slots;
}

export function generateSlots(
  start: Temporal.PlainDate,
  days: number,
  periods: Period[],
  duration: number,
  timezone: string,
  blocked: Interval[],
  now: Date,
) {
  return scheduledIntervals(start, days, periods, duration, timezone).filter(
    (slot) =>
      slot.startAt > now &&
      !blocked.some((interval) => overlaps(slot, interval)),
  );
}

export function scheduledIntervals(
  start: Temporal.PlainDate,
  days: number,
  periods: Period[],
  duration: number,
  timezone: string,
) {
  const slots: Interval[] = [];
  for (let day = 0; day < days; day++) {
    slots.push(
      ...dailySlots(start.add({ days: day }), periods, duration, timezone),
    );
  }
  return slots.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}

export function scheduledSlotStatus(
  slot: Interval,
  now: Date,
  appointments: Interval[],
  timeOff: Interval[],
  accepting: boolean,
): SlotStatus {
  if (slot.startAt <= now) return 'PAST';
  if (appointments.some((appointment) => overlaps(slot, appointment)))
    return 'BOOKED';
  if (!accepting || timeOff.some((period) => overlaps(slot, period)))
    return 'UNAVAILABLE';
  return 'AVAILABLE';
}

export async function lockDoctor(
  tx: Prisma.TransactionClient,
  doctorId: string,
) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM DoctorProfile WHERE id = ${doctorId} FOR UPDATE
  `;
  if (!rows.length) throw new PublicHttpException('Doctor not found.', 404);
}

export async function assertAppointmentsFit(
  tx: Prisma.TransactionClient,
  doctorId: string,
  periods: Period[],
  duration: number,
  timezone: string,
  isAvailable: boolean,
) {
  const appointments = await tx.appointment.findMany({
    where: {
      doctorId,
      status: { in: [...BLOCKING_STATUSES] },
      endAt: { gt: new Date() },
    },
    select: { startAt: true, endAt: true },
  });
  if (
    appointments.some(
      (appointment) =>
        !isAvailable ||
        !dailySlots(
          clinicDate(appointment.startAt, timezone),
          periods,
          duration,
          timezone,
        ).some(
          (slot) =>
            +slot.startAt === +appointment.startAt &&
            +slot.endAt === +appointment.endAt,
        ),
    )
  ) {
    throw new PublicHttpException(
      'This change would invalidate an active appointment.',
      409,
    );
  }
}
