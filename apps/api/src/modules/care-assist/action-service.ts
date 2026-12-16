import { Injectable } from '@nestjs/common';
import { appointmentWorkflow } from '@careflow/shared';
import type {
  AssistAction,
  AssistActionInput,
  AssistDoctor,
} from '@careflow/shared';
import { z } from 'zod';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { PublicHttpException } from '../../common/filters/http-exception-filter';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma-service';
import { AppointmentService } from '../appointments/appointment-service';
import { AvailabilityService } from '../availability/availability-service';
import { clinicDate } from '../availability/scheduling';
import { DoctorService } from '../doctors/doctor-service';
import { AssistConfig } from './assist-config';
import { lockPatient } from './usage-service';

const startAt = z.iso.datetime({ offset: true });
export const actionInput = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('BOOK'),
    doctorId: z.uuid(),
    startAt,
    reason: z.string().trim().min(3).max(1000),
  }),
  z.strictObject({
    type: z.literal('RESCHEDULE'),
    appointmentId: z.uuid(),
    startAt,
  }),
  z.strictObject({
    type: z.literal('CANCEL'),
    appointmentId: z.uuid(),
    reason: z.string().trim().min(3).max(500),
  }),
]);
type Summary = Pick<
  AssistAction,
  'doctor' | 'timezone' | 'startAt' | 'endAt' | 'reason'
>;

function view(row: {
  id: string;
  type: AssistAction['type'];
  status: 'PENDING' | 'SUCCEEDED';
  summary: Prisma.JsonValue;
  result: Prisma.JsonValue;
  createdAt: Date;
  expiresAt: Date;
}): AssistAction {
  return {
    ...(row.summary as unknown as Summary),
    id: row.id,
    type: row.type,
    state:
      row.status === 'SUCCEEDED'
        ? 'SUCCEEDED'
        : row.expiresAt <= new Date()
          ? 'EXPIRED'
          : 'PENDING',
    result: row.result as AssistAction['result'],
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}

@Injectable()
export class ActionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentService,
    private readonly doctors: DoctorService,
    private readonly availability: AvailabilityService,
    private readonly config: AssistConfig,
  ) {}

  async get(userId: string, id: string) {
    return view(
      await this.prisma.aiPendingAction.findFirstOrThrow({
        where: { id, userId },
      }),
    );
  }

  private async summary(
    user: AuthenticatedUser,
    input: AssistActionInput,
  ): Promise<Summary> {
    const existing =
      input.type === 'BOOK'
        ? null
        : await this.appointments.detail(user, input.appointmentId);
    if (
      existing &&
      !appointmentWorkflow(
        existing.status,
        Date.parse(existing.startAt),
        Boolean(existing.consultationStartedAt),
        Date.now(),
      ).canReschedule
    ) {
      throw new PublicHttpException(
        'Only upcoming active appointments can be changed.',
        409,
      );
    }
    const doctorId =
      input.type === 'BOOK' ? input.doctorId : existing!.doctor.id;
    let doctor: AssistDoctor;
    try {
      const publicInfo = await this.doctors.publicDetails(doctorId);
      doctor = {
        id: publicInfo.id,
        name: publicInfo.name,
        avatarUrl: publicInfo.avatarUrl,
        specialization: publicInfo.specialization.name,
        consultationDuration: publicInfo.consultationDuration,
        consultationFee: publicInfo.consultationFee,
      };
    } catch (error) {
      if (
        input.type !== 'CANCEL' ||
        !existing ||
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2025'
      )
        throw error;
      doctor = {
        ...existing.doctor,
        consultationFee: '',
        consultationDuration:
          (Date.parse(existing.endAt) - Date.parse(existing.startAt)) / 60_000,
      };
    }

    if (input.type === 'CANCEL' && existing)
      return {
        doctor,
        timezone: this.config.timezone,
        startAt: existing.startAt,
        endAt: existing.endAt,
        reason: input.reason,
      };
    if (input.type === 'CANCEL')
      throw new PublicHttpException('Appointment not found.', 404);
    const day = clinicDate(
      new Date(input.startAt),
      this.config.timezone,
    ).toString();
    const slots = await this.availability.slots(doctorId, {
      from: day,
      days: 1,
    });
    const slot = slots.slots.find(
      (candidate) =>
        Date.parse(candidate.startAt) === Date.parse(input.startAt),
    );
    if (!slot)
      throw new PublicHttpException(
        'This time is no longer available. Refresh the slot list and select another time.',
        409,
      );
    return {
      doctor,
      timezone: slots.timezone,
      ...slot,
      reason: input.type === 'BOOK' ? input.reason : (existing?.reason ?? null),
    };
  }

  async prepare(
    user: AuthenticatedUser,
    requestId: string,
    input: AssistActionInput,
  ) {
    const owner = { userId: user.id, requestId };
    const prior = await this.prisma.aiPendingAction.findUnique({
      where: { userId_requestId: owner },
    });
    if (prior) return view(prior);
    const summary = await this.summary(user, input);
    return this.prisma.$transaction(
      async (tx) => {
        await lockPatient(tx, user.id);
        const duplicate = await tx.aiPendingAction.findUnique({
          where: { userId_requestId: owner },
        });
        if (duplicate) return view(duplicate);
        const now = new Date();
        await tx.aiPendingAction.deleteMany({
          where: {
            userId: user.id,
            expiresAt: { lt: new Date(+now - 7 * 86400000) },
          },
        });
        if (
          (await tx.aiPendingAction.count({
            where: {
              userId: user.id,
              status: 'PENDING',
              expiresAt: { gt: now },
            },
          })) >= 10
        ) {
          throw new PublicHttpException(
            'You have several appointment changes awaiting review. Confirm one or wait for it to expire.',
            429,
          );
        }
        return view(
          await tx.aiPendingAction.create({
            data: {
              ...owner,
              type: input.type,
              payload: input as Prisma.InputJsonValue,
              summary: summary as unknown as Prisma.InputJsonValue,
              expiresAt: new Date(+now + this.config.actionTtl * 1000),
            },
          }),
        );
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  async confirm(user: AuthenticatedUser, id: string) {
    return this.prisma.$transaction(
      async (tx) => {
        await lockPatient(tx, user.id);
        const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM AiPendingAction WHERE id = ${id} AND userId = ${user.id} FOR UPDATE
      `;
        if (!locked.length)
          throw new PublicHttpException('Appointment action not found.', 404);
        const action = await tx.aiPendingAction.findUniqueOrThrow({
          where: { id },
        });
        if (action.status === 'SUCCEEDED') return view(action);
        if (action.expiresAt <= new Date())
          throw new PublicHttpException(
            'This confirmation expired. Review the appointment again.',
            409,
          );
        const input = actionInput.safeParse(action.payload);
        if (!input.success || input.data.type !== action.type)
          throw new PublicHttpException(
            'This change can no longer be confirmed.',
            409,
          );

        const command = input.data;
        const result =
          command.type === 'BOOK'
            ? await this.appointments.book(user, command, tx)
            : command.type === 'RESCHEDULE'
              ? await this.appointments.reschedule(
                  user,
                  command.appointmentId,
                  command.startAt,
                  tx,
                )
              : await this.appointments.cancel(
                  user,
                  command.appointmentId,
                  command.reason,
                  tx,
                );
        return view(
          await tx.aiPendingAction.update({
            where: { id },
            data: {
              status: 'SUCCEEDED',
              executedAt: new Date(),
              result: { appointmentId: result.id, status: result.status },
            },
          }),
        );
      },
      { isolationLevel: 'ReadCommitted', timeout: 10000 },
    );
  }
}
