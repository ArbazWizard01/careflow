import { Temporal } from '@js-temporal/polyfill';
import { appointmentWorkflow } from '@careflow/shared';
import type {
  Consultation,
  FinalizedPrescription,
  MedicalRecord,
  Page,
} from '@careflow/shared';
import { Injectable } from '@nestjs/common';

import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { PublicHttpException } from '../../common/filters/http-exception-filter';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma-service';
import {
  AppointmentService,
  APPOINTMENT_SELECT,
  appointmentScope,
  projectAppointment,
} from '../appointments/appointment-service';
import type { AppointmentQueryDto } from '../appointments/appointment-dto';
import type { SaveConsultationDto } from './clinical-dto';

const MEDICATION_SELECT = {
  medicationName: true,
  dosage: true,
  frequency: true,
  duration: true,
  instructions: true,
} as const;
const PRESCRIPTION_SELECT = {
  id: true,
  instructions: true,
  issuedAt: true,
  items: {
    select: MEDICATION_SELECT,
    orderBy: [{ medicationName: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.PrescriptionSelect;
const CONSULTATION_SELECT = {
  id: true,
  createdAt: true,
  symptoms: true,
  diagnosis: true,
  treatmentPlan: true,
  followUpDate: true,
  prescription: { select: PRESCRIPTION_SELECT },
} satisfies Prisma.ConsultationSelect;

type ConsultationRow = Prisma.ConsultationGetPayload<{
  select: typeof CONSULTATION_SELECT;
}> & { clinicalNotes?: string | null };

function projectConsultation(
  row: ConsultationRow,
  finalized: boolean,
): Consultation {
  const { prescription, followUpDate } = row;
  return {
    id: row.id,
    symptoms: row.symptoms,
    diagnosis: row.diagnosis,
    treatmentPlan: row.treatmentPlan,
    ...(row.clinicalNotes === undefined
      ? {}
      : { clinicalNotes: row.clinicalNotes }),
    finalized,
    followUpDate: followUpDate?.toISOString().slice(0, 10) ?? null,
    prescription: prescription
      ? {
          ...prescription,
          issuedAt: finalized ? prescription.issuedAt.toISOString() : null,
        }
      : null,
  };
}

function followUp(value: string | null | undefined) {
  if (!value) return value;
  try {
    const date = Temporal.PlainDate.from(value, { overflow: 'reject' });
    if (date.year < 1900 || date.year > 9999) throw new Error();
    return new Date(date.toString() + 'T00:00:00.000Z');
  } catch {
    throw new PublicHttpException('Enter a valid follow-up date.', 400);
  }
}

@Injectable()
export class ClinicalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentService,
  ) {}

  async consultation(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.appointment.findFirstOrThrow({
      where: {
        ...appointmentScope(user),
        id,
        status: user.role === 'PATIENT' ? 'COMPLETED' : undefined,
      },
      select: {
        status: true,
        consultation: {
          select: {
            ...CONSULTATION_SELECT,
            clinicalNotes: user.role === 'DOCTOR',
          },
        },
      },
    });
    if (!row.consultation)
      throw new PublicHttpException('No consultation has been saved.', 404);
    return projectConsultation(row.consultation, row.status === 'COMPLETED');
  }

  start(user: AuthenticatedUser, id: string) {
    return this.appointments.change(user, id, async (tx, appointment) => {
      const now = new Date();
      if (
        !appointmentWorkflow(
          appointment.status,
          +appointment.startAt,
          Boolean(appointment.consultation),
          +now,
        ).canStart
      ) {
        throw new PublicHttpException(
          appointment.status === 'CONFIRMED' && !appointment.consultation
            ? 'The consultation start window has not opened.'
            : 'This consultation cannot be started.',
          409,
        );
      }
      const consultation = await tx.consultation.create({
        data: {
          appointmentId: id,
          symptoms: '',
          diagnosis: '',
          createdAt: now,
        },
        select: { createdAt: true },
      });
      return projectAppointment(
        { ...appointment, consultation },
        this.appointments.timezone,
      );
    });
  }

  save(user: AuthenticatedUser, id: string, input: SaveConsultationDto) {
    return this.appointments.change(user, id, async (tx, appointment) => {
      if (appointment.status !== 'CONFIRMED' || !appointment.consultation) {
        throw new PublicHttpException(
          'Start the consultation before saving a draft.',
          409,
        );
      }
      const data = {
        symptoms: input.symptoms,
        diagnosis: input.diagnosis,
        clinicalNotes: input.clinicalNotes,
        treatmentPlan: input.treatmentPlan,
        followUpDate: followUp(input.followUpDate),
      };
      const { id: consultationId } = await tx.consultation.update({
        where: { appointmentId: id },
        data,
        select: { id: true },
      });

      if (input.prescription === null) {
        await tx.prescriptionItem.deleteMany({
          where: { prescription: { consultationId } },
        });
        await tx.prescription.deleteMany({ where: { consultationId } });
      } else if (input.prescription) {
        const items = input.prescription.items.map(
          ({ medicationName, dosage, frequency, duration, instructions }) => ({
            medicationName,
            dosage,
            frequency,
            duration,
            instructions,
          }),
        );
        const instructions = input.prescription.instructions;
        await tx.prescription.upsert({
          where: { consultationId },
          create: { consultationId, instructions, items: { create: items } },
          update: { instructions, items: { deleteMany: {}, create: items } },
          select: { id: true },
        });
      }
      const consultation = await tx.consultation.findUniqueOrThrow({
        where: { id: consultationId },
        select: { ...CONSULTATION_SELECT, clinicalNotes: true },
      });
      return projectConsultation(consultation, false);
    });
  }

  async history(
    user: AuthenticatedUser,
    query: AppointmentQueryDto,
  ): Promise<Page<MedicalRecord>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const name = query.search ? { contains: query.search } : undefined;
    const where: Prisma.AppointmentWhereInput = {
      ...appointmentScope(user),
      status: 'COMPLETED',
      consultation: { isNot: null },
      AND: name
        ? [
            user.role === 'PATIENT'
              ? { doctor: { user: { name } } }
              : { patient: { user: { name } } },
          ]
        : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.appointment.findMany({
        where,
        select: {
          ...APPOINTMENT_SELECT,
          consultation: { select: CONSULTATION_SELECT },
        },
        orderBy: [{ startAt: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: (page - 1) * limit,
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return {
      page,
      limit,
      total,
      items: rows.flatMap((row) =>
        row.consultation
          ? [
              {
                appointment: projectAppointment(
                  row,
                  this.appointments.timezone,
                ),
                consultation: projectConsultation(row.consultation, true),
              },
            ]
          : [],
      ),
    };
  }

  async prescriptions(
    user: AuthenticatedUser,
    query: AppointmentQueryDto,
  ): Promise<Page<FinalizedPrescription>> {
    const where = {
      consultation: {
        appointment: {
          ...appointmentScope(user),
          status: 'COMPLETED' as const,
        },
      },
    };
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.prescription.findMany({
        where,
        select: {
          ...PRESCRIPTION_SELECT,
          consultation: {
            select: { appointment: { select: APPOINTMENT_SELECT } },
          },
        },
        orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: (page - 1) * limit,
      }),
      this.prisma.prescription.count({ where }),
    ]);
    return {
      page,
      limit,
      total,
      items: rows.map(({ consultation, issuedAt, ...row }) => ({
        ...row,
        issuedAt: issuedAt.toISOString(),
        appointment: projectAppointment(
          consultation.appointment,
          this.appointments.timezone,
        ),
      })),
    };
  }

  async prescription(
    user: AuthenticatedUser,
    id: string,
  ): Promise<FinalizedPrescription> {
    const { consultation, issuedAt, ...row } =
      await this.prisma.prescription.findFirstOrThrow({
        where: {
          id,
          consultation: {
            appointment: { ...appointmentScope(user), status: 'COMPLETED' },
          },
        },
        select: {
          ...PRESCRIPTION_SELECT,
          consultation: {
            select: { appointment: { select: APPOINTMENT_SELECT } },
          },
        },
      });
    return {
      ...row,
      issuedAt: issuedAt.toISOString(),
      appointment: projectAppointment(
        consultation.appointment,
        this.appointments.timezone,
      ),
    };
  }
}
