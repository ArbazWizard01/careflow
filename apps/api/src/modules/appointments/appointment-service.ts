import { Temporal } from '@js-temporal/polyfill';
import { appointmentWorkflow } from '@careflow/shared';
import type {
  Appointment,
  DashboardCounts,
  DoctorStatusChange,
  Page,
} from '@careflow/shared';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { PublicHttpException } from '../../common/filters/http-exception-filter';
import type { Environment } from '../../config/environment';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma-service';
import {
  BLOCKING_STATUSES,
  clinicDate,
  generateSlots,
  lockDoctor,
  parseClinicInstant,
} from '../availability/scheduling';
import type {
  AppointmentQueryDto,
  BookAppointmentDto,
} from './appointment-dto';

export const APPOINTMENT_SELECT = {
  id: true,
  doctorId: true,
  patientId: true,
  startAt: true,
  endAt: true,
  status: true,
  reason: true,
  cancellationReason: true,
  createdAt: true,
  updatedAt: true,
  cancelledAt: true,
  completedAt: true,
  consultation: { select: { createdAt: true } },
  doctor: {
    select: {
      id: true,
      user: { select: { name: true, avatarUrl: true } },
      specialization: { select: { name: true } },
    },
  },
  patient: { select: { user: { select: { name: true, avatarUrl: true } } } },
} satisfies Prisma.AppointmentSelect;
type AppointmentRow = Prisma.AppointmentGetPayload<{
  select: typeof APPOINTMENT_SELECT;
}>;

export function projectAppointment(
  row: AppointmentRow,
  timezone: string,
  operational = false,
): Appointment {
  return {
    id: row.id,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    status: row.status,
    reason: operational ? null : row.reason,
    cancellationReason: operational ? null : row.cancellationReason,
    createdAt: row.createdAt.toISOString(),
    consultationStartedAt: row.consultation?.createdAt.toISOString() ?? null,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    noShowAt: row.status === 'NO_SHOW' ? row.updatedAt.toISOString() : null,
    completedAt: row.completedAt?.toISOString() ?? null,
    timezone,
    doctor: {
      id: row.doctor.id,
      ...row.doctor.user,
      specialization: row.doctor.specialization.name,
    },
    patient: row.patient.user,
  };
}

export function appointmentScope(
  user: AuthenticatedUser,
): Prisma.AppointmentWhereInput {
  if (user.role === 'PATIENT')
    return { patient: { userId: user.id, user: { isActive: true } } };
  if (user.role === 'DOCTOR')
    return { doctor: { userId: user.id, user: { isActive: true } } };
  return {};
}

function workflow(row: AppointmentRow, now: Date) {
  return appointmentWorkflow(
    row.status,
    +row.startAt,
    Boolean(row.consultation),
    +now,
  );
}

const inConsultation = {
  status: 'CONFIRMED',
  consultation: { isNot: null },
} satisfies Prisma.AppointmentWhereInput;

function scheduledAppointments(
  now: Date,
  upcoming: boolean,
): Prisma.AppointmentWhereInput {
  return {
    startAt: upcoming ? { gt: now } : { lte: now },
    status: { in: [...BLOCKING_STATUSES] },
    consultation: { is: null },
  };
}

function dateBoundary(value: string, timezone: string, nextDay = false) {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error();
    const date = Temporal.PlainDate.from(value, { overflow: 'reject' });
    if (date.year < 1900 || date.year > 9998) throw new Error();
    return new Date(
      date.add({ days: nextDay ? 1 : 0 }).toZonedDateTime(timezone)
        .epochMilliseconds,
    );
  } catch {
    throw new PublicHttpException('Enter a valid calendar date.', 400);
  }
}

function statusConflict(message: string): never {
  throw new PublicHttpException(message, 409);
}

@Injectable()
export class AppointmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  get timezone() {
    return this.config.get('CLINIC_TIMEZONE', { infer: true });
  }

  private today(now: Date) {
    const value = clinicDate(now, this.timezone).toString();
    return {
      gte: dateBoundary(value, this.timezone),
      lt: dateBoundary(value, this.timezone, true),
    };
  }

  async list(
    user: AuthenticatedUser,
    query: AppointmentQueryDto,
  ): Promise<Page<Appointment>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const now = new Date();
    const clauses: Prisma.AppointmentWhereInput[] = [appointmentScope(user)];
    if (query.view === 'today') clauses.push({ startAt: this.today(now) });
    if (query.view === 'upcoming')
      clauses.push(scheduledAppointments(now, true));
    if (query.view === 'unresolved')
      clauses.push(scheduledAppointments(now, false));
    if (query.view === 'in-consultation') clauses.push(inConsultation);
    if (query.view === 'past')
      clauses.push({
        OR: [
          scheduledAppointments(now, false),
          { status: { notIn: [...BLOCKING_STATUSES] } },
        ],
      });
    const from = query.from
      ? dateBoundary(query.from, this.timezone)
      : undefined;
    const to = query.to
      ? dateBoundary(query.to, this.timezone, true)
      : undefined;
    if (from && to && from >= to)
      throw new PublicHttpException(
        'Start date must be on or before end date.',
        400,
      );
    if (from || to) clauses.push({ startAt: { gte: from, lt: to } });
    if (query.search) {
      const name = { contains: query.search };
      clauses.push({
        OR: [{ doctor: { user: { name } } }, { patient: { user: { name } } }],
      });
    }
    const where = {
      AND: clauses,
      doctorId: query.doctorId,
      status: query.status,
    };
    const direction =
      query.view === 'upcoming' || query.view === 'today' ? 'asc' : 'desc';
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.appointment.findMany({
        where,
        select: APPOINTMENT_SELECT,
        take: limit,
        skip: (page - 1) * limit,
        orderBy: [
          query.view === 'recent'
            ? { updatedAt: 'desc' }
            : { startAt: direction },
          { id: direction },
        ],
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return {
      items: rows.map((row) =>
        projectAppointment(row, this.timezone, user.role === 'ADMIN'),
      ),
      page,
      limit,
      total,
    };
  }

  async detail(user: AuthenticatedUser, id: string) {
    return projectAppointment(
      await this.prisma.appointment.findFirstOrThrow({
        where: { id, ...appointmentScope(user) },
        select: APPOINTMENT_SELECT,
      }),
      this.timezone,
      user.role === 'ADMIN',
    );
  }

  private async transaction<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
    existingTx?: Prisma.TransactionClient,
  ): Promise<T> {
    if (existingTx) return operation(existingTx);
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: 'ReadCommitted',
        });
      } catch (error) {
        // P2034 means the transaction was rolled back. No side effects leave the transaction.
        if (
          attempt >= 1 ||
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== 'P2034'
        )
          throw error;
      }
    }
  }

  async change<T>(
    user: AuthenticatedUser,
    id: string,
    operation: (
      tx: Prisma.TransactionClient,
      row: AppointmentRow,
    ) => Promise<T>,
    existingTx?: Prisma.TransactionClient,
  ) {
    return this.transaction(async (tx) => {
      const where = { id, ...appointmentScope(user) };
      const location = await tx.appointment.findFirstOrThrow({
        where,
        select: { doctorId: true },
      });
      await lockDoctor(tx, location.doctorId);
      const row = await tx.appointment.findFirstOrThrow({
        where,
        select: APPOINTMENT_SELECT,
      });
      return operation(tx, row);
    }, existingTx);
  }

  private async validateSlot(
    tx: Prisma.TransactionClient,
    doctorId: string,
    value: string,
    excludeId?: string,
  ) {
    const startAt = parseClinicInstant(value, this.timezone);
    const now = new Date();
    if (startAt <= now)
      throw new PublicHttpException(
        'Choose an appointment time in the future.',
        400,
      );
    const today = clinicDate(now, this.timezone);
    const date = clinicDate(startAt, this.timezone);
    if (Temporal.PlainDate.compare(date, today.add({ days: 90 })) > 0) {
      throw new PublicHttpException(
        'Choose an appointment within the next 90 days.',
        400,
      );
    }
    const doctor = await tx.doctorProfile.findUniqueOrThrow({
      where: { id: doctorId },
      select: {
        isAvailable: true,
        consultationDuration: true,
        user: { select: { isActive: true, role: true } },
        availability: { where: { isActive: true, dayOfWeek: date.dayOfWeek } },
      },
    });
    if (
      !doctor.user.isActive ||
      doctor.user.role !== 'DOCTOR' ||
      !doctor.isAvailable
    ) {
      return statusConflict('This doctor is no longer accepting appointments.');
    }
    const slot = generateSlots(
      date,
      1,
      doctor.availability,
      doctor.consultationDuration,
      this.timezone,
      [],
      now,
    ).find((candidate) => +candidate.startAt === +startAt);
    if (!slot)
      return statusConflict(
        'This time is outside the doctor’s current working slots.',
      );
    const overlap = {
      startAt: { lt: slot.endAt },
      endAt: { gt: slot.startAt },
    };
    const leave = await tx.doctorTimeOff.findFirst({
      where: { doctorId, ...overlap },
      select: { id: true },
    });
    const booking = await tx.appointment.findFirst({
      where: {
        doctorId,
        ...overlap,
        id: excludeId ? { not: excludeId } : undefined,
        status: { in: [...BLOCKING_STATUSES] },
      },
      select: { id: true },
    });
    if (leave || booking)
      return statusConflict(
        'That time is no longer available. Choose another slot.',
      );
    return slot;
  }

  private async guardPatientTime(
    tx: Prisma.TransactionClient,
    patientId: string,
    slot: { startAt: Date; endAt: Date },
    excludeId?: string,
  ) {
    // Keep lock order doctor → patient for every write that adds an active interval.
    await tx.$queryRaw`SELECT id FROM PatientProfile WHERE id = ${patientId} FOR UPDATE`;
    const conflict = await tx.appointment.findFirst({
      where: {
        patientId,
        id: excludeId ? { not: excludeId } : undefined,
        status: { in: [...BLOCKING_STATUSES] },
        startAt: { lt: slot.endAt },
        endAt: { gt: slot.startAt },
      },
      select: { id: true },
    });
    if (conflict)
      statusConflict(
        'You already have an appointment that overlaps this time. Choose another time or change your existing appointment.',
      );
  }

  async book(
    user: AuthenticatedUser,
    input: BookAppointmentDto,
    existingTx?: Prisma.TransactionClient,
  ) {
    return this.transaction(async (tx) => {
      await lockDoctor(tx, input.doctorId);
      const slot = await this.validateSlot(tx, input.doctorId, input.startAt);
      const patient = await tx.patientProfile.findFirstOrThrow({
        where: { userId: user.id, user: { isActive: true } },
        select: { id: true },
      });
      await this.guardPatientTime(tx, patient.id, slot);
      const row = await tx.appointment.create({
        data: {
          ...slot,
          doctorId: input.doctorId,
          patientId: patient.id,
          reason: input.reason,
        },
        select: APPOINTMENT_SELECT,
      });
      return projectAppointment(row, this.timezone);
    }, existingTx);
  }

  reschedule(
    user: AuthenticatedUser,
    id: string,
    startAt: string,
    existingTx?: Prisma.TransactionClient,
  ) {
    return this.change(
      user,
      id,
      async (tx, row) => {
        if (!workflow(row, new Date()).canReschedule)
          return statusConflict(
            'Only upcoming active appointments can be rescheduled.',
          );
        const slot = await this.validateSlot(tx, row.doctorId, startAt, id);
        await this.guardPatientTime(tx, row.patientId, slot, id);
        const updated = await tx.appointment.update({
          where: { id },
          data: slot,
          select: APPOINTMENT_SELECT,
        });
        return projectAppointment(updated, this.timezone);
      },
      existingTx,
    );
  }

  cancel(
    user: AuthenticatedUser,
    id: string,
    reason: string,
    existingTx?: Prisma.TransactionClient,
  ) {
    return this.change(
      user,
      id,
      async (tx, row) => {
        if (
          !workflow(row, new Date()).canCancel ||
          (user.role === 'PATIENT' && row.startAt <= new Date())
        ) {
          return statusConflict('This appointment can no longer be cancelled.');
        }
        const updated = await tx.appointment.update({
          where: { id },
          data: {
            status: 'CANCELLED',
            cancellationReason: reason,
            cancelledAt: new Date(),
          },
          select: APPOINTMENT_SELECT,
        });
        return projectAppointment(
          updated,
          this.timezone,
          user.role === 'ADMIN',
        );
      },
      existingTx,
    );
  }

  updateStatus(
    user: AuthenticatedUser,
    id: string,
    status: DoctorStatusChange,
  ) {
    return this.change(user, id, async (tx, row) => {
      const now = new Date();
      if (
        status === 'CONFIRMED'
          ? row.status !== 'PENDING'
          : row.status !== 'CONFIRMED'
      ) {
        return statusConflict(
          'That transition is unavailable for this appointment.',
        );
      }
      const policy = workflow(row, now);
      if (status === 'NO_SHOW' && !policy.canMarkNoShow)
        return statusConflict(
          policy.inConsultation
            ? 'A consultation has already started.'
            : 'The no-show grace period has not ended.',
        );
      if (status === 'COMPLETED') {
        if (!policy.canComplete)
          return statusConflict(
            'Start the consultation and wait until the scheduled time before completing it.',
          );
        const consultation = await tx.consultation.findUnique({
          where: { appointmentId: id },
          select: { id: true, symptoms: true, diagnosis: true },
        });
        if (!consultation?.symptoms.trim() || !consultation.diagnosis.trim())
          return statusConflict(
            'Save symptoms and diagnosis before completing the appointment.',
          );
        await tx.prescription.updateMany({
          where: { consultationId: consultation.id },
          data: { issuedAt: now },
        });
      }
      const updated = await tx.appointment.update({
        where: { id },
        data: { status, completedAt: status === 'COMPLETED' ? now : undefined },
        select: APPOINTMENT_SELECT,
      });
      return projectAppointment(updated, this.timezone);
    });
  }

  async statusDistribution() {
    const rows = await this.prisma.appointment.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    return rows.map(({ status, _count }) => ({ status, count: _count._all }));
  }

  async counts(user: AuthenticatedUser): Promise<DashboardCounts> {
    const scope = appointmentScope(user);
    const now = new Date();
    const count = (where: Prisma.AppointmentWhereInput) =>
      this.prisma.appointment.count({ where: { ...scope, ...where } });
    if (user.role === 'PATIENT') {
      const [upcoming, activeConsultations, completed, prescriptions] =
        await this.prisma.$transaction([
          count(scheduledAppointments(now, true)),
          count(inConsultation),
          count({ status: 'COMPLETED', consultation: { isNot: null } }),
          count({
            status: 'COMPLETED',
            consultation: { prescription: { isNot: null } },
          }),
        ]);
      return {
        role: user.role,
        upcoming,
        activeConsultations,
        completed,
        prescriptions,
      };
    }
    if (user.role === 'DOCTOR') {
      const [today, pending, activeConsultations, completed] =
        await this.prisma.$transaction([
          count({ startAt: this.today(now), status: { not: 'CANCELLED' } }),
          count({ status: 'PENDING' }),
          count(inConsultation),
          count({ status: 'COMPLETED', consultation: { isNot: null } }),
        ]);
      return {
        role: user.role,
        today,
        pending,
        activeConsultations,
        completed,
      };
    }
    const [patients, doctors, total, today, pending, completed, cancelled] =
      await this.prisma.$transaction([
        this.prisma.patientProfile.count(),
        this.prisma.doctorProfile.count({
          where: { user: { isActive: true } },
        }),
        count({}),
        count({ startAt: this.today(now) }),
        count({ status: 'PENDING' }),
        count({ status: 'COMPLETED' }),
        count({ status: 'CANCELLED' }),
      ]);
    return {
      role: user.role,
      patients,
      doctors,
      total,
      today,
      pending,
      completed,
      cancelled,
    };
  }
}
