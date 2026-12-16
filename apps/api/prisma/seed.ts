import { seedClinical } from './seed-clinical';
import 'dotenv/config';
import { hash } from 'bcrypt';

import { normalizeEmail } from '../src/common/utils/normalize-email';
import { databaseUrlSchema } from '../src/config/environment';
import { PrismaClient, type Prisma } from '../src/generated/prisma/client';
import { createMysqlAdapter } from '../src/prisma/mysql-adapter';

const SPECIALIZATIONS = [
  ['General Medicine', 'general-medicine'],
  ['Cardiology', 'cardiology'],
  ['Dermatology', 'dermatology'],
  ['Pediatrics', 'pediatrics'],
  ['Orthopedics', 'orthopedics'],
  ['Neurology', 'neurology'],
] as const;

const DOCTORS = [
  ['Dr. Rowan Demo', 'general-medicine', 'MD, General Medicine', 8, '650.00'],
  ['Dr. Avery Demo', 'cardiology', 'DM, Cardiology', 12, '1100.00'],
  ['Dr. Quinn Demo', 'dermatology', 'MD, Dermatology', 6, '800.00'],
  ['Dr. Riley Demo', 'pediatrics', 'MD, Pediatrics', 9, '750.00'],
  ['Dr. Jordan Demo', 'orthopedics', 'MS, Orthopedics', 11, '950.00'],
] as const;

const PATIENT_NAMES = [
  'Alex',
  'Bailey',
  'Casey',
  'Drew',
  'Eden',
  'Finley',
  'Jamie',
  'Morgan',
  'Parker',
  'Taylor',
];

async function createDemoUser(
  tx: Prisma.TransactionClient,
  alias: string,
  name: string,
  role: 'ADMIN' | 'DOCTOR' | 'PATIENT',
  passwordHash: string,
) {
  const email = normalizeEmail(`${alias}@careflow.example`);
  const user = await tx.user.upsert({
    where: { email },
    create: { name, email, role, passwordHash },
    update: {},
    select: { id: true, role: true },
  });
  if (user.role !== role)
    throw new Error('Existing demo account has an unexpected role');
  return user;
}

async function seed() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error(
      'Demo seeding requires NODE_ENV=development and a development database',
    );
  }
  const password = process.env.DEMO_SEED_PASSWORD;
  if (!password || password.length < 12 || Buffer.byteLength(password) > 72) {
    throw new Error(
      'Set DEMO_SEED_PASSWORD to at least 12 characters and at most 72 bytes',
    );
  }
  const url = databaseUrlSchema.safeParse(process.env.DATABASE_URL);
  if (!url.success)
    throw new Error('Set a valid development MySQL DATABASE_URL');

  const passwordHash = await hash(password, 12);
  const prisma = new PrismaClient({ adapter: createMysqlAdapter(url.data) });
  try {
    await prisma.$transaction(
      async (tx) => {
        for (const [name, slug] of SPECIALIZATIONS) {
          await tx.specialization.upsert({
            where: { slug },
            create: { name, slug },
            update: {},
          });
        }

        await createDemoUser(
          tx,
          'admin',
          'CareFlow Demo Administrator',
          'ADMIN',
          passwordHash,
        );
        for (const [
          index,
          [name, slug, qualification, experienceYears, consultationFee],
        ] of DOCTORS.entries()) {
          const user = await createDemoUser(
            tx,
            `doctor${index + 1}`,
            name,
            'DOCTOR',
            passwordHash,
          );
          const specialization = await tx.specialization.findUniqueOrThrow({
            where: { slug },
          });
          await tx.doctorProfile.upsert({
            where: { userId: user.id },
            create: {
              userId: user.id,
              specializationId: specialization.id,
              qualification,
              experienceYears,
              biography: `Fictional ${specialization.name.toLowerCase()} clinician for the CareFlow demo.`,
              consultationFee,
              consultationDuration: 30,
              availability: {
                create: Array.from({ length: 5 }, (_, dayIndex) => [
                  {
                    dayOfWeek: dayIndex + 1,
                    startTime: 540 + 30 * (index % 2),
                    endTime: 720,
                  },
                  { dayOfWeek: dayIndex + 1, startTime: 840, endTime: 1020 },
                ]).flat(),
              },
            },
            update: {},
          });
        }

        for (const [index, name] of PATIENT_NAMES.entries()) {
          const user = await createDemoUser(
            tx,
            `patient${index + 1}`,
            `${name} Demo`,
            'PATIENT',
            passwordHash,
          );
          await tx.patientProfile.upsert({
            where: { userId: user.id },
            create: { userId: user.id },
            update: {},
          });
        }
      },
      { timeout: 30_000 },
    );
    if (process.env.DEMO_CLINICAL_FIXTURES === 'true') {
      await seedClinical(prisma, process.env.CLINIC_TIMEZONE || 'Asia/Kolkata');
    }
    console.log('CareFlow development fixtures are ready');
  } finally {
    await prisma.$disconnect();
  }
}

void seed().catch((error: unknown) => {
  const publicMessages = [
    'Demo seeding requires',
    'Set DEMO_SEED_PASSWORD',
    'Set a valid development',
  ];
  console.error(
    error instanceof Error &&
      publicMessages.some((message) => error.message.startsWith(message))
      ? error.message
      : 'CareFlow development seed failed',
  );
  process.exitCode = 1;
});
