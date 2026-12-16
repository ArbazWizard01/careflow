import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { hash } from 'bcrypt';
import { config as loadEnvironment } from 'dotenv';
import request from 'supertest';
import { configureApp } from '../src/configure-app';
import {
  clinicDate,
  parseClinicInstant,
} from '../src/modules/availability/scheduling';
import { PrismaService } from '../src/prisma/prisma-service';

const describeDatabase =
  process.env.CAREFLOW_DB_TESTS === '1' ? describe : describe.skip;
const API = '/api/v1';
const ORIGIN = 'http://localhost:3000';
const ZONE = 'Asia/Kolkata';
const prefix = randomUUID();
const fixtureEmail = (label: string) =>
  label + '-' + prefix + '@phase3-test.example';
const patientEmail = fixtureEmail('patient');
const otherEmail = fixtureEmail('other');
const doctorEmail = fixtureEmail('doctor');
const secondDoctorEmail = fixtureEmail('second-doctor');
const adminEmail = fixtureEmail('admin');
const fixtureEmails = [
  patientEmail,
  otherEmail,
  doctorEmail,
  secondDoctorEmail,
  adminEmail,
];
const slug = 'phase3-test-' + prefix;
const password = randomBytes(6).toString('base64url');
const reason = 'Fictional appointment reason';
const symptoms = 'Fictional symptoms';
const diagnosis = 'Fictional clinical summary';

describeDatabase('appointment and clinical workflows against MySQL', () => {
  const originalEnvironment = process.env;
  let app: INestApplication;
  let prisma: PrismaService;
  let doctorId: string;
  let secondDoctorId: string;
  let patient: string;
  let other: string;
  let doctor: string;
  let secondDoctor: string;
  let admin: string;
  let completedId: string;
  let prescriptionId: string;
  const date = clinicDate(new Date(), ZONE).add({ days: 2 });
  const at = (time: string) =>
    parseClinicInstant(date.toString() + 'T' + time, ZONE).toISOString();
  const http = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
  const setOrigin = { Origin: ORIGIN };
  const book = (token: string, time: string, selectedDoctorId = doctorId) =>
    http()
      .post(API + '/appointments')
      .set(auth(token))
      .send({ doctorId: selectedDoctorId, startAt: at(time), reason });
  const change = (id: string, token: string, operation: string, body: object) =>
    http()
      .patch(API + '/appointments/' + id + '/' + operation)
      .set(auth(token))
      .send(body);
  const clinical = (id: string) =>
    API + '/appointments/' + id + '/consultation';

  beforeAll(async () => {
    process.env = { ...originalEnvironment };
    loadEnvironment({ quiet: true });
    const url = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL);
    if (!url || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
      throw new Error('Use local MySQL for fixture tests');
    Object.assign(process.env, {
      NODE_ENV: 'test',
      FRONTEND_ORIGIN: ORIGIN,
      CLINIC_TIMEZONE: ZONE,
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
      SWAGGER_ENABLED: 'false',
      TRUST_PROXY_HOPS: '0',
    });
    const { AppModule } =
      jest.requireActual<typeof import('../src/app.module')>(
        '../src/app.module',
      );
    app = await NestFactory.create(AppModule, {
      logger: false,
      abortOnError: false,
    });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    const specialization = await prisma.specialization.create({
      data: { slug, name: 'Phase 3 ' + prefix },
    });
    const passwordHash = await hash(password, 12);
    for (const email of [doctorEmail, secondDoctorEmail]) {
      const profile = await prisma.doctorProfile.create({
        data: {
          user: {
            create: {
              email,
              name: 'Phase 3 Doctor',
              role: 'DOCTOR',
              passwordHash,
            },
          },
          specialization: { connect: { id: specialization.id } },
          qualification: 'Demo',
          experienceYears: 2,
          biography: 'Fictional',
          consultationFee: 300,
          consultationDuration: email === secondDoctorEmail ? 20 : 30,
          availability: {
            create: { dayOfWeek: date.dayOfWeek, startTime: 540, endTime: 840 },
          },
          timeOff: {
            create: {
              startAt: new Date(at('13:00')),
              endAt: new Date(at('14:00')),
            },
          },
        },
      });
      if (email === doctorEmail) doctorId = profile.id;
      else secondDoctorId = profile.id;
    }
    await prisma.user.create({
      data: {
        email: adminEmail,
        name: 'Phase 3 Admin',
        role: 'ADMIN',
        passwordHash,
      },
    });
    const login = async (email: string) => {
      const response = await http()
        .post(API + '/auth/login')
        .set(setOrigin)
        .send({ email, password })
        .expect(200);
      return response.body.accessToken as string;
    };
    [doctor, secondDoctor, admin] = await Promise.all([
      login(doctorEmail),
      login(secondDoctorEmail),
      login(adminEmail),
    ]);
  }, 25000);

  afterAll(async () => {
    try {
      if (prisma) {
        const scope = {
          patient: { user: { email: { in: [patientEmail, otherEmail] } } },
        };
        await prisma.$transaction([
          prisma.prescriptionItem.deleteMany({
            where: { prescription: { consultation: { appointment: scope } } },
          }),
          prisma.prescription.deleteMany({
            where: { consultation: { appointment: scope } },
          }),
          prisma.consultation.deleteMany({ where: { appointment: scope } }),
          prisma.appointment.deleteMany({ where: scope }),
          prisma.doctorTimeOff.deleteMany({
            where: { doctor: { user: { email: { in: fixtureEmails } } } },
          }),
          prisma.doctorAvailability.deleteMany({
            where: { doctor: { user: { email: { in: fixtureEmails } } } },
          }),
          prisma.doctorProfile.deleteMany({
            where: { user: { email: { in: fixtureEmails } } },
          }),
          prisma.patientProfile.deleteMany({
            where: { user: { email: { in: fixtureEmails } } },
          }),
          prisma.user.deleteMany({ where: { email: { in: fixtureEmails } } }),
          prisma.specialization.deleteMany({ where: { slug } }),
        ]);
      }
    } finally {
      await app?.close();
      process.env = originalEnvironment;
    }
  }, 15000);

  it('accepts eight characters and distinguishes invalid fields and duplicate email', async () => {
    const register = (email: string, pass: string) =>
      http()
        .post(API + '/auth/register')
        .set(setOrigin)
        .send({ name: 'Phase 3 Patient', email, password: pass });
    const invalid = await register(patientEmail, '1234567').expect(400);
    expect(invalid.body.message).toMatch(/password/i);
    expect(password).toHaveLength(8);
    patient = (await register(patientEmail, password).expect(201)).body
      .accessToken as string;
    other = (await register(otherEmail, password).expect(201)).body
      .accessToken as string;
    await register(patientEmail, password).expect(409);
  });

  it('verifies the locally seeded credentials and revokes the test sessions', async () => {
    const seedPassword = process.env.DEMO_SEED_PASSWORD;
    if (!seedPassword)
      throw new Error('Set the development DEMO_SEED_PASSWORD');
    for (const [alias, role] of [
      ['patient1', 'PATIENT'],
      ['doctor1', 'DOCTOR'],
      ['admin', 'ADMIN'],
    ]) {
      const result = await http()
        .post(API + '/auth/login')
        .set(setOrigin)
        .send({ email: alias + '@careflow.example', password: seedPassword })
        .expect(200);
      expect(result.body.user.role).toBe(role);
      const cookies = result.headers['set-cookie'] as unknown as string[];
      await http()
        .post(API + '/auth/logout')
        .set(setOrigin)
        .set('Cookie', cookies[0].split(';')[0])
        .expect(204);
    }
  }, 15000);

  it('prevents simultaneous patient overlaps across doctors and allows rebooking after cancellation', async () => {
    const requests = await Promise.all([
      book(patient, '12:00', doctorId),
      book(patient, '12:20', secondDoctorId),
    ]);
    expect(requests.map(({ status }) => status).sort()).toEqual([201, 409]);
    const made = requests.find(({ status }) => status === 201)!;
    const conflict = requests.find(({ status }) => status === 409)!;
    expect(conflict.body.message).toMatch(/overlaps this time/i);
    await change(made.body.id as string, patient, 'cancel', { reason }).expect(
      200,
    );
    const first = await book(patient, '12:00', doctorId).expect(201);
    const second = await book(patient, '12:40', secondDoctorId).expect(201);
    await change(second.body.id as string, patient, 'reschedule', {
      startAt: at('12:20'),
    }).expect(409);
    await change(first.body.id as string, patient, 'cancel', { reason }).expect(
      200,
    );
    await change(second.body.id as string, patient, 'reschedule', {
      startAt: at('12:20'),
    }).expect(200);
    await change(second.body.id as string, patient, 'cancel', {
      reason,
    }).expect(200);
  });

  it('rejects past, outside-hours, unaligned and time-off bookings', async () => {
    await book(patient, '08:00').expect(409);
    await book(patient, '09:15').expect(409);
    await book(patient, '13:00').expect(409);
    await http()
      .post(API + '/appointments')
      .set(auth(patient))
      .send({
        doctorId,
        startAt: new Date(Date.now() - 60000).toISOString(),
        reason,
      })
      .expect(400);
  });

  it('serializes conflicting requests and permits an adjacent appointment', async () => {
    const results = await Promise.all([
      book(patient, '09:00'),
      book(other, '09:00'),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    await book(other, '09:30').expect(201);
    const active = await prisma.appointment.findMany({
      where: { doctorId, status: { in: ['PENDING', 'CONFIRMED'] } },
      orderBy: { startAt: 'asc' },
    });
    expect(active).toHaveLength(2);
    expect(+active[0].endAt).toBe(+active[1].startAt);
  });

  it('supports rescheduling and cancellation without weakening ownership checks', async () => {
    const fixture = await book(patient, '10:00').expect(201);
    const id = fixture.body.id as string;
    await http()
      .get(API + '/appointments/' + id)
      .set(auth(other))
      .expect(404);
    await http()
      .get(API + '/appointments/' + id)
      .set(auth(secondDoctor))
      .expect(404);
    await change(id, secondDoctor, 'status', { status: 'CONFIRMED' }).expect(
      404,
    );
    await change(id, patient, 'status', { status: 'CONFIRMED' }).expect(403);
    await change(id, patient, 'reschedule', { startAt: at('09:30') }).expect(
      409,
    );
    await change(id, patient, 'reschedule', { startAt: at('10:30') }).expect(
      200,
    );
    await change(id, patient, 'reschedule', { startAt: at('10:30') }).expect(
      200,
    );
    await change(id, doctor, 'status', { status: 'CONFIRMED' }).expect(200);
    await change(id, doctor, 'status', { status: 'NO_SHOW' }).expect(409);
    await change(id, admin, 'cancel', {
      reason: 'Fictional operational closure',
    }).expect(200);
    await change(id, doctor, 'status', { status: 'COMPLETED' }).expect(409);
    await book(other, '10:30').expect(201);
    const view = await http()
      .get(API + '/admin/appointments?doctorId=' + doctorId)
      .set(auth(admin))
      .expect(200);
    expect(
      view.body.items.every(
        (item: { reason: string | null }) => item.reason === null,
      ),
    ).toBe(true);
  });

  it('preserves one draft, rolls back edits on failure, and finalizes its prescription atomically', async () => {
    const fixture = await book(patient, '11:00').expect(201);
    completedId = fixture.body.id as string;
    await change(completedId, doctor, 'status', { status: 'CONFIRMED' }).expect(
      200,
    );
    await change(completedId, doctor, 'status', { status: 'COMPLETED' }).expect(
      409,
    );
    const start = (token: string) =>
      http()
        .post(clinical(completedId) + '/start')
        .set(auth(token));
    await start(patient).expect(403);
    await start(secondDoctor).expect(404);
    await start(doctor).expect(409);
    await change(completedId, doctor, 'status', { status: 'NO_SHOW' }).expect(
      409,
    );
    // Advance only this test-owned booking into its consultation window.
    await prisma.appointment.update({
      where: { id: completedId },
      data: {
        startAt: new Date(Date.now() + 5 * 60_000),
        endAt: new Date(Date.now() + 35 * 60_000),
      },
    });
    const draft = {
      symptoms,
      diagnosis: '',
      clinicalNotes: 'Private fictional note',
      treatmentPlan: 'Fictional plan',
      prescription: {
        instructions: 'Demonstration only',
        items: ['A', 'B'].map((suffix) => ({
          medicationName: 'Fictional item ' + suffix,
          dosage: 'Demo dose',
          frequency: 'Demo frequency',
          duration: 'Demo duration',
        })),
      },
    };
    const save = (body: object) =>
      http().put(clinical(completedId)).set(auth(doctor)).send(body);
    await save(draft).expect(409);
    const starts = await Promise.all([start(doctor), start(doctor)]);
    expect(starts.map(({ status }) => status).sort()).toEqual([201, 409]);
    const started = starts.find(({ status }) => status === 201)!;
    expect(started.body.consultationStartedAt).toEqual(expect.any(String));
    for (const token of [patient, doctor]) {
      const active = await http()
        .get(API + '/appointments?view=in-consultation')
        .set(auth(token))
        .expect(200);
      expect(active.body.items).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: completedId })]),
      );
      const upcoming = await http()
        .get(API + '/appointments?view=upcoming')
        .set(auth(token))
        .expect(200);
      expect(upcoming.body.items).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: completedId })]),
      );
      const counts = await http()
        .get(API + '/dashboard/counts')
        .set(auth(token))
        .expect(200);
      expect(counts.body.activeConsultations).toBe(1);
    }
    await change(completedId, patient, 'reschedule', {
      startAt: at('12:00'),
    }).expect(409);
    await change(completedId, admin, 'cancel', {
      reason: 'Fictional cancellation',
    }).expect(409);
    const first = await save(draft).expect(200);
    prescriptionId = first.body.prescription.id as string;
    expect(first.body.prescription.issuedAt).toBeNull();
    await http().get(clinical(completedId)).set(auth(patient)).expect(404);
    await http()
      .get(API + '/prescriptions/' + prescriptionId)
      .set(auth(patient))
      .expect(404);
    await change(completedId, doctor, 'status', { status: 'COMPLETED' }).expect(
      409,
    );
    expect(
      (
        await prisma.appointment.findUniqueOrThrow({
          where: { id: completedId },
        })
      ).status,
    ).toBe('CONFIRMED');
    await save({ ...draft, diagnosis, followUpDate: '2030-02-31' }).expect(400);
    expect(
      (
        await prisma.consultation.findUniqueOrThrow({
          where: { appointmentId: completedId },
        })
      ).diagnosis,
    ).toBe('');
    const updated = await save({ ...draft, diagnosis }).expect(200);
    expect(updated.body.id).toBe(first.body.id);
    await http()
      .get(clinical(completedId))
      .set(auth(doctor))
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          diagnosis,
          clinicalNotes: draft.clinicalNotes,
        });
        expect(body.prescription.items).toHaveLength(2);
      });
    expect(
      await prisma.consultation.count({
        where: { appointmentId: completedId },
      }),
    ).toBe(1);
    await change(completedId, doctor, 'status', { status: 'COMPLETED' }).expect(
      409,
    );
    await prisma.appointment.update({
      where: { id: completedId },
      data: {
        startAt: new Date(Date.now() - 17 * 60_000),
        endAt: new Date(Date.now() + 13 * 60_000),
      },
    });
    await change(completedId, doctor, 'status', { status: 'NO_SHOW' }).expect(
      409,
    );
    const completions = await Promise.all([
      change(completedId, doctor, 'status', { status: 'COMPLETED' }),
      change(completedId, doctor, 'status', { status: 'COMPLETED' }),
    ]);
    expect(completions.map(({ status }) => status).sort()).toEqual([200, 409]);
    await start(doctor).expect(409);
    const finalized = await prisma.appointment.findUniqueOrThrow({
      where: { id: completedId },
      include: {
        consultation: {
          include: { prescription: { include: { items: true } } },
        },
      },
    });
    expect(finalized.status).toBe('COMPLETED');
    expect(finalized.completedAt).toEqual(
      finalized.consultation?.prescription?.issuedAt,
    );
    expect(finalized.consultation?.prescription?.items).toHaveLength(2);
    await save({ ...draft, diagnosis }).expect(409);
    await change(completedId, patient, 'reschedule', {
      startAt: at('12:00'),
    }).expect(409);
  });

  it('keeps past unresolved visits accessible and marks no-show only after the grace period', async () => {
    const item = await book(patient, '11:30').expect(201);
    const id = item.body.id as string;
    await change(id, doctor, 'status', { status: 'CONFIRMED' }).expect(200);
    await prisma.appointment.update({
      where: { id },
      data: {
        startAt: new Date(Date.now() - 2 * 60_000),
        endAt: new Date(Date.now() + 28 * 60_000),
      },
    });
    await change(id, doctor, 'status', { status: 'NO_SHOW' }).expect(409);
    const unresolved = await http()
      .get(API + '/appointments?view=unresolved')
      .set(auth(doctor))
      .expect(200);
    expect(unresolved.body.items).toEqual(
      expect.arrayContaining([expect.objectContaining({ id })]),
    );
    const upcoming = await http()
      .get(API + '/appointments?view=upcoming')
      .set(auth(patient))
      .expect(200);
    expect(
      upcoming.body.items.map((row: { id: string }) => row.id),
    ).not.toContain(id);
    await prisma.appointment.update({
      where: { id },
      data: {
        startAt: new Date(Date.now() - 16 * 60_000),
        endAt: new Date(Date.now() + 14 * 60_000),
      },
    });
    await change(id, secondDoctor, 'status', { status: 'NO_SHOW' }).expect(404);
    const missed = await change(id, doctor, 'status', {
      status: 'NO_SHOW',
    }).expect(200);
    expect(missed.body).toMatchObject({
      status: 'NO_SHOW',
      noShowAt: expect.any(String),
      consultationStartedAt: null,
    });
    await change(id, doctor, 'status', { status: 'NO_SHOW' }).expect(409);
    await change(id, doctor, 'status', { status: 'CONFIRMED' }).expect(409);
    await http()
      .post(clinical(id) + '/start')
      .set(auth(doctor))
      .expect(409);
  });

  it('isolates medical histories, private notes, and finalized prescriptions', async () => {
    const summary = await http()
      .get(clinical(completedId))
      .set(auth(patient))
      .expect(200);
    expect(summary.body).not.toHaveProperty('clinicalNotes');
    expect(summary.body.diagnosis).toBe(diagnosis);
    const doctorSummary = await http()
      .get(clinical(completedId))
      .set(auth(doctor))
      .expect(200);
    expect(doctorSummary.body.clinicalNotes).toBe('Private fictional note');
    await http().get(clinical(completedId)).set(auth(admin)).expect(403);
    await http().get(clinical(completedId)).set(auth(secondDoctor)).expect(404);
    await http()
      .get(API + '/prescriptions/' + prescriptionId)
      .set(auth(patient))
      .expect(200);
    await http()
      .get(API + '/prescriptions/' + prescriptionId)
      .set(auth(other))
      .expect(404);
    await http()
      .get(API + '/prescriptions/' + prescriptionId)
      .set(auth(admin))
      .expect(403);
    const own = await http()
      .get(API + '/medical-history')
      .set(auth(patient))
      .expect(200);
    const unrelated = await http()
      .get(API + '/medical-history')
      .set(auth(other))
      .expect(200);
    expect(own.body.total).toBe(1);
    expect(unrelated.body.total).toBe(0);
  });
});
