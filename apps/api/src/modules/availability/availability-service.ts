import { PublicHttpException } from '../../common/filters/http-exception-filter';
import { Temporal } from '@js-temporal/polyfill';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SlotList } from '@careflow/shared';

import type { Environment } from '../../config/environment';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma-service';
import type {
  SlotQueryDto,
  TimeOffDto,
  WorkingPeriodDto,
  UpdateScheduleDto,
} from './availability-dto';
import {
  assertAppointmentsFit,
  BLOCKING_STATUSES,
  clinicDate,
  scheduledIntervals,
  scheduledSlotStatus,
  lockDoctor,
  parseClinicInstant,
  validatePeriod,
} from './scheduling';

const PERIOD_SELECT = {
  id: true,
  dayOfWeek: true,
  startTime: true,
  endTime: true,
  isActive: true,
} as const;
const TIME_OFF_SELECT = {
  id: true,
  startAt: true,
  endAt: true,
  reason: true,
} as const;
const PERIOD_ORDER = [
  { dayOfWeek: 'asc' },
  { startTime: 'asc' },
] satisfies Prisma.DoctorAvailabilityOrderByWithRelationInput[];

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  get timezone() {
    return this.config.get('CLINIC_TIMEZONE', { infer: true });
  }

  async schedule(userId: string) {
    const doctor = await this.prisma.doctorProfile.findUniqueOrThrow({
      where: { userId },
      select: {
        consultationDuration: true,
        isAvailable: true,
        availability: { select: PERIOD_SELECT, orderBy: PERIOD_ORDER },
        timeOff: {
          select: TIME_OFF_SELECT,
          where: { endAt: { gt: new Date() } },
          orderBy: { startAt: 'asc' },
        },
      },
    });
    return {
      timezone: this.timezone,
      consultationDuration: doctor.consultationDuration,
      isAvailable: doctor.isAvailable,
      workingPeriods: doctor.availability,
      timeOff: doctor.timeOff,
    };
  }

  private async change<T>(
    userId: string,
    run: (
      tx: Prisma.TransactionClient,
      doctor: {
        id: string;
        consultationDuration: number;
        isAvailable: boolean;
      },
    ) => Promise<T>,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const { id } = await tx.doctorProfile.findUniqueOrThrow({
          where: { userId },
          select: { id: true },
        });
        await lockDoctor(tx, id);
        const doctor = await tx.doctorProfile.findFirst({
          where: { id, user: { isActive: true } },
          select: { id: true, consultationDuration: true, isAvailable: true },
        });
        if (!doctor) throw new PublicHttpException('Doctor not found.', 404);
        return run(tx, doctor);
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  updateSettings(userId: string, input: UpdateScheduleDto) {
    return this.change(userId, async (tx, doctor) => {
      const duration =
        input.consultationDuration ?? doctor.consultationDuration;
      const isAvailable = input.isAvailable ?? doctor.isAvailable;
      if (
        duration !== doctor.consultationDuration ||
        isAvailable !== doctor.isAvailable
      ) {
        const periods = await tx.doctorAvailability.findMany({
          where: { doctorId: doctor.id },
        });
        await assertAppointmentsFit(
          tx,
          doctor.id,
          periods,
          duration,
          this.timezone,
          isAvailable,
        );
      }
      return tx.doctorProfile.update({
        where: { id: doctor.id },
        data: { consultationDuration: duration, isAvailable },
        select: { consultationDuration: true, isAvailable: true },
      });
    });
  }

  savePeriod(userId: string, input: WorkingPeriodDto, periodId?: string) {
    return this.change(userId, async (tx, doctor) => {
      const periods = await tx.doctorAvailability.findMany({
        where: { doctorId: doctor.id },
        select: PERIOD_SELECT,
      });
      const existing = periods.find((period) => period.id === periodId);
      if (periodId && !existing)
        throw new PublicHttpException('Working period not found.', 404);
      const others = periods.filter((period) => period.id !== periodId);
      const candidate = {
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        isActive: input.isActive ?? existing?.isActive ?? true,
      };
      validatePeriod(candidate, others);
      if (existing) {
        await assertAppointmentsFit(
          tx,
          doctor.id,
          [...others, candidate],
          doctor.consultationDuration,
          this.timezone,
          doctor.isAvailable,
        );
        return tx.doctorAvailability.update({
          where: { id: existing.id },
          data: candidate,
          select: PERIOD_SELECT,
        });
      }
      return tx.doctorAvailability.create({
        data: { ...candidate, doctorId: doctor.id },
        select: PERIOD_SELECT,
      });
    });
  }

  deletePeriod(userId: string, periodId: string) {
    return this.change(userId, async (tx, doctor) => {
      const periods = await tx.doctorAvailability.findMany({
        where: { doctorId: doctor.id },
        select: PERIOD_SELECT,
      });
      const remaining = periods.filter((period) => period.id !== periodId);
      if (remaining.length === periods.length)
        throw new PublicHttpException('Working period not found.', 404);
      await assertAppointmentsFit(
        tx,
        doctor.id,
        remaining,
        doctor.consultationDuration,
        this.timezone,
        doctor.isAvailable,
      );
      await tx.doctorAvailability.delete({ where: { id: periodId } });
    });
  }

  saveTimeOff(userId: string, input: TimeOffDto, timeOffId?: string) {
    return this.change(userId, async (tx, doctor) => {
      const startAt = parseClinicInstant(input.startAt, this.timezone);
      const endAt = parseClinicInstant(input.endAt, this.timezone);
      if (startAt < new Date() || endAt <= startAt) {
        throw new PublicHttpException(
          'Time off must start in the future and end after it starts.',
          400,
        );
      }
      const conflict = await tx.appointment.findFirst({
        where: {
          doctorId: doctor.id,
          status: { in: [...BLOCKING_STATUSES] },
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
        select: { id: true },
      });
      if (conflict)
        throw new PublicHttpException(
          'Time off overlaps an active appointment.',
          409,
        );
      const data = { startAt, endAt, reason: input.reason };
      return timeOffId
        ? tx.doctorTimeOff.update({
            where: { id: timeOffId, doctorId: doctor.id },
            data,
            select: TIME_OFF_SELECT,
          })
        : tx.doctorTimeOff.create({
            data: { ...data, doctorId: doctor.id },
            select: TIME_OFF_SELECT,
          });
    });
  }

  deleteTimeOff(userId: string, timeOffId: string) {
    return this.change(userId, async (tx, doctor) => {
      await tx.doctorTimeOff.delete({
        where: { id: timeOffId, doctorId: doctor.id },
      });
    });
  }

  async slots(doctorId: string, query: SlotQueryDto): Promise<SlotList> {
    const now = new Date();
    const today = clinicDate(now, this.timezone);
    let start = today;
    if (query.from) {
      try {
        start = Temporal.PlainDate.from(query.from, { overflow: 'reject' });
      } catch {
        throw new PublicHttpException('Enter a valid start date.', 400);
      }
      if (
        Temporal.PlainDate.compare(start, today) < 0 ||
        Temporal.PlainDate.compare(start, today.add({ days: 90 })) > 0
      ) {
        throw new PublicHttpException(
          'Choose a date within the next 90 days.',
          400,
        );
      }
    }
    const days = query.days ?? 7;
    const lower = new Date(
      start.toZonedDateTime(this.timezone).epochMilliseconds,
    );
    const upper = new Date(
      start.add({ days }).toZonedDateTime(this.timezone).epochMilliseconds,
    );
    const interval = { startAt: { lt: upper }, endAt: { gt: lower } };
    const doctor = await this.prisma.doctorProfile.findFirstOrThrow({
      where: { id: doctorId, user: { role: 'DOCTOR', isActive: true } },
      select: {
        isAvailable: true,
        consultationDuration: true,
        availability: { where: { isActive: true }, select: PERIOD_SELECT },
        timeOff: { where: interval, select: { startAt: true, endAt: true } },
        appointments: {
          where: { ...interval, status: { in: [...BLOCKING_STATUSES] } },
          select: { startAt: true, endAt: true },
        },
      },
    });
    const scheduledSlots = scheduledIntervals(
      start,
      days,
      doctor.availability,
      doctor.consultationDuration,
      this.timezone,
    ).map((slot) => ({
      startAt: slot.startAt.toISOString(),
      endAt: slot.endAt.toISOString(),
      status: scheduledSlotStatus(
        slot,
        now,
        doctor.appointments,
        doctor.timeOff,
        doctor.isAvailable,
      ),
    }));
    return {
      timezone: this.timezone,
      startsOn: start.toString(),
      days,
      slots: scheduledSlots
        .filter(({ status }) => status === 'AVAILABLE')
        .map(({ startAt, endAt }) => ({ startAt, endAt })),
      scheduledSlots,
    };
  }
}
