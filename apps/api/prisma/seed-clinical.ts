import type { PrismaClient } from '../src/generated/prisma/client';
import {
  BLOCKING_STATUSES,
  clinicDate,
  generateSlots,
  lockDoctor,
} from '../src/modules/availability/scheduling';

const FIXTURES = [
  {
    id: '00000000-0000-4000-8000-000000000301',
    status: 'PENDING',
    reason: 'Fictional appointment request',
  },
  {
    id: '00000000-0000-4000-8000-000000000302',
    status: 'CONFIRMED',
    reason: 'Fictional follow-up request',
  },
  {
    id: '00000000-0000-4000-8000-000000000303',
    status: 'COMPLETED',
    reason: 'Fictional completed consultation',
  },
  {
    id: '00000000-0000-4000-8000-000000000304',
    status: 'CANCELLED',
    reason: 'Fictional cancelled appointment',
  },
] as const;

export async function seedClinical(prisma: PrismaClient, timezone: string) {
  await prisma.$transaction(
    async (tx) => {
      const base = await tx.doctorProfile.findFirstOrThrow({
        where: { user: { email: 'doctor1@careflow.example' } },
        select: { id: true },
      });
      await lockDoctor(tx, base.id);
      const doctor = await tx.doctorProfile.findUniqueOrThrow({
        where: { id: base.id },
        select: {
          consultationDuration: true,
          isAvailable: true,
          availability: true,
          timeOff: true,
          user: { select: { isActive: true } },
        },
      });
      const patient = await tx.patientProfile.findFirstOrThrow({
        where: { user: { email: 'patient1@careflow.example', isActive: true } },
        select: { id: true },
      });
      const now = new Date();
      const today = clinicDate(now, timezone);
      const occupied = await tx.appointment.findMany({
        where: {
          doctorId: base.id,
          status: { in: [...BLOCKING_STATUSES] },
          endAt: { gt: now },
        },
        select: { startAt: true, endAt: true },
      });
      const upcoming =
        doctor.user.isActive && doctor.isAvailable
          ? generateSlots(
              today,
              14,
              doctor.availability,
              doctor.consultationDuration,
              timezone,
              [...occupied, ...doctor.timeOff],
              now,
            )
          : [];
      const past = generateSlots(
        today.subtract({ days: 10 }),
        7,
        doctor.availability,
        doctor.consultationDuration,
        timezone,
        doctor.timeOff,
        new Date(0),
      );

      for (const fixture of FIXTURES) {
        const exists = await tx.appointment.findUnique({
          where: { id: fixture.id },
          select: { id: true },
        });
        if (exists) continue;
        const terminal =
          fixture.status === 'COMPLETED' || fixture.status === 'CANCELLED';
        const time = terminal ? past.shift() : upcoming.shift();
        if (!time) continue;
        const completed = fixture.status === 'COMPLETED';
        const cancelled = fixture.status === 'CANCELLED';
        await tx.appointment.create({
          data: {
            ...fixture,
            ...time,
            doctorId: base.id,
            patientId: patient.id,
            cancelledAt: cancelled ? time.startAt : undefined,
            cancellationReason: cancelled
              ? 'Fictional schedule change'
              : undefined,
            completedAt: completed ? time.endAt : undefined,
            consultation: completed
              ? {
                  create: {
                    symptoms: 'Fictional demo symptoms',
                    diagnosis: 'Fictional consultation summary',
                    treatmentPlan: 'Demonstration follow-up plan',
                    clinicalNotes:
                      'Fictional note restricted to the assigned doctor',
                    prescription: {
                      create: {
                        issuedAt: time.endAt,
                        instructions:
                          'Fictional demonstration. Not valid for medical use.',
                        items: {
                          create: ['A', 'B'].map((label) => ({
                            medicationName: 'Fictional item ' + label,
                            dosage: 'Demo only',
                            frequency: 'Demo only',
                            duration: 'Demo only',
                          })),
                        },
                      },
                    },
                  },
                }
              : undefined,
          },
          select: { id: true },
        });
      }
    },
    { isolationLevel: 'ReadCommitted' },
  );
}
