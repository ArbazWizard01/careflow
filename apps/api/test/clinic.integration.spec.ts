import { randomBytes, randomUUID } from 'node:crypto';
import { Temporal } from '@js-temporal/polyfill';
import { type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'bcrypt';
import { config as loadEnvironment } from 'dotenv';
import request from 'supertest';
import sharp from 'sharp';

import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma-service';
import {
  clinicDate,
  parseClinicInstant,
} from '../src/modules/availability/scheduling';

const describeDatabase =
  process.env.CAREFLOW_DB_TESTS === '1' ? describe : describe.skip;
const ORIGIN = 'http://localhost:3000';
const API = '/api/v1';
const ZONE = 'Asia/Kolkata';
const runId = randomUUID();
const patientEmail = 'patient-' + runId + '@phase2-test.example';
const doctorEmail = 'doctor-' + runId + '@phase2-test.example';
const adminEmail = 'admin-' + runId + '@phase2-test.example';
const password = randomBytes(18).toString('hex');
const slug = 'phase2-test-' + runId;

function cookie(headers: Record<string, unknown>) {
  const values = headers['set-cookie'];
  if (!Array.isArray(values) || typeof values[0] !== 'string')
    throw new Error('Refresh cookie was not set');
  return values[0].split(';')[0];
}

describeDatabase('CareFlow against MySQL with isolated fixtures', () => {
  const originalEnvironment = process.env;
  let app: INestApplication;
  let prisma: PrismaService;
  let adminAccess: string;
  let patientAccess: string;
  let doctorAccess: string;
  let doctorId: string;
  let specializationId: string;
  let periodId: string;

  const http = () => request(app.getHttpServer());
  const login = (email: string, inputPassword = password) =>
    http()
      .post(API + '/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: inputPassword });
  const auth = (access: string) => 'Bearer ' + access;

  beforeAll(async () => {
    process.env = { ...originalEnvironment };
    loadEnvironment({ quiet: true });
    if (!process.env.DATABASE_URL)
      throw new Error('Set a local development DATABASE_URL');
    const url = new URL(process.env.DATABASE_URL);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      throw new Error('These fixture tests require a local MySQL host');
    }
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
    await prisma.user.create({
      data: {
        email: adminEmail,
        name: 'Phase 2 Test Admin',
        role: 'ADMIN',
        passwordHash: await hash(password, 12),
      },
      select: { id: true },
    });
    adminAccess = (await login(adminEmail).expect(200)).body
      .accessToken as string;
  }, 25_000);

  afterAll(async () => {
    try {
      if (prisma) {
        const fixtureEmails = [patientEmail, doctorEmail, adminEmail];
        await prisma.$transaction([
          prisma.appointment.deleteMany({
            where: {
              doctor: { user: { email: doctorEmail } },
              patient: { user: { email: patientEmail } },
            },
          }),
          prisma.doctorTimeOff.deleteMany({
            where: { doctor: { user: { email: doctorEmail } } },
          }),
          prisma.doctorAvailability.deleteMany({
            where: { doctor: { user: { email: doctorEmail } } },
          }),
          prisma.doctorProfile.deleteMany({
            where: { user: { email: doctorEmail } },
          }),
          prisma.patientProfile.deleteMany({
            where: { user: { email: patientEmail } },
          }),
          prisma.user.deleteMany({ where: { email: { in: fixtureEmails } } }),
          prisma.specialization.deleteMany({ where: { slug } }),
        ]);
      }
    } finally {
      await app?.close();
      process.env = originalEnvironment;
    }
  }, 15_000);

  it('registers a normalized patient atomically and handles duplicates', async () => {
    const register = () =>
      http()
        .post(API + '/auth/register')
        .set('Origin', ORIGIN)
        .send({
          name: 'Phase 2 Test Patient',
          email: ' ' + patientEmail.toUpperCase() + ' ',
          password,
        });
    const result = await register().expect(201);
    patientAccess = result.body.accessToken as string;
    expect(result.body.user).toMatchObject({
      email: patientEmail,
      role: 'PATIENT',
    });
    expect(result.body).not.toHaveProperty('refreshToken');
    expect(result.body.user).not.toHaveProperty('passwordHash');
    expect(result.headers['set-cookie'][0]).toMatch(
      /Path=\/api\/v1\/auth;.*HttpOnly.*SameSite=Lax/,
    );
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: patientEmail },
      select: { passwordHash: true, patientProfile: { select: { id: true } } },
    });
    expect(user.patientProfile?.id).toBeDefined();
    expect(user.passwordHash).not.toBe(password);
    await register().expect(409);
  });

  it('handles successful and invalid login and requires a trusted origin', async () => {
    await http()
      .post(API + '/auth/login')
      .set('Origin', 'https://untrusted.example')
      .send({ email: patientEmail, password })
      .expect(403);
    const invalid = await login(patientEmail, 'incorrect-password').expect(401);
    expect(invalid.body.message).toBe('Invalid email or password.');
    const missing = await login(
      'missing-' + runId + '@phase2-test.example',
    ).expect(401);
    expect(missing.body.message).toBe(invalid.body.message);
    const result = await login(patientEmail).expect(200);
    expect(result.body.user.email).toBe(patientEmail);
  });

  it('rotates once across concurrent refresh requests and rejects a revoked session', async () => {
    const loggedIn = await login(patientEmail).expect(200);
    const previous = cookie(loggedIn.headers);
    const refresh = (value: string) =>
      http()
        .post(API + '/auth/refresh')
        .set('Origin', ORIGIN)
        .set('Cookie', value);
    const results = await Promise.all([refresh(previous), refresh(previous)]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 401]);
    const winner = results.find(({ status }) => status === 200);
    if (!winner)
      throw new Error('Concurrent refresh test produced no rotation');
    const next = cookie(winner.headers);
    expect(next).not.toBe(previous);
    await refresh(previous).expect(401);
    await http()
      .post(API + '/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', next)
      .expect(204);
    await refresh(next).expect(401);
    await http()
      .get(API + '/auth/me')
      .set('Authorization', auth(winner.body.accessToken as string))
      .expect(401);
  });

  it('restores a valid refresh session after its access token expires', async () => {
    const loggedIn = await login(patientEmail).expect(200);
    const jwt = app.get(JwtService);
    const { sub, sid } = jwt.decode<{ sub: string; sid: string }>(
      loggedIn.body.accessToken as string,
    );
    const expired = await jwt.signAsync(
      { typ: 'access', sid },
      {
        secret: process.env.JWT_ACCESS_SECRET,
        subject: sub,
        issuer: 'careflow',
        audience: 'careflow-api',
        expiresIn: -1,
        algorithm: 'HS256',
      },
    );
    const me = (token: string) =>
      http()
        .get(API + '/auth/me')
        .set('Authorization', auth(token));
    await me(expired).expect(401);
    const restored = await http()
      .post(API + '/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie(loggedIn.headers))
      .expect(200);
    expect(cookie(restored.headers)).not.toBe(cookie(loggedIn.headers));
    const result = await me(restored.body.accessToken as string).expect(200);
    expect(result.body).toMatchObject({ email: patientEmail, role: 'PATIENT' });
  });

  it('enforces roles and profile allowlists', async () => {
    await http()
      .get(API + '/admin/overview')
      .set('Authorization', auth(patientAccess))
      .expect(403);
    await http()
      .patch(API + '/users/me')
      .set('Authorization', auth(patientAccess))
      .send({ role: 'ADMIN' })
      .expect(400);
    await http()
      .patch(API + '/users/me')
      .set('Authorization', auth(patientAccess))
      .send({ doctorProfile: { biography: 'Unauthorised' } })
      .expect(403);
    await http()
      .patch(API + '/users/me')
      .set('Authorization', auth(patientAccess))
      .send({ phone: '5550101', patientProfile: { bloodGroup: 'O+' } })
      .expect(200);
    await http()
      .get(API + '/admin/overview')
      .set('Authorization', auth(adminAccess))
      .expect(200);
  });

  it('validates, serves, replaces and removes the authenticated profile photo', async () => {
    const photo = await sharp({
      create: { width: 24, height: 24, channels: 3, background: '#145A57' },
    })
      .png()
      .toBuffer();
    const route = API + '/users/me/avatar';
    await http()
      .post(route)
      .attach('photo', photo, {
        filename: 'photo.png',
        contentType: 'image/png',
      })
      .expect(401);
    const upload = (content: Buffer) =>
      http()
        .post(route)
        .set('Authorization', auth(patientAccess))
        .attach('photo', content, {
          filename: 'photo.png',
          contentType: 'image/png',
        });
    await upload(Buffer.from('<svg/>')).expect(400);
    const first = await upload(photo).expect(201);
    const firstPath = API + (first.body.avatarUrl as string);
    await http()
      .get(firstPath)
      .expect('Content-Type', 'image/webp')
      .expect(200);
    await http()
      .patch(API + '/users/me')
      .set('Authorization', auth(adminAccess))
      .send({ avatarUrl: first.body.avatarUrl })
      .expect(400);
    const second = await upload(photo).expect(201);
    expect(second.body.avatarUrl).not.toBe(first.body.avatarUrl);
    await http().get(firstPath).expect(404);
    await http()
      .delete(route)
      .set('Authorization', auth(adminAccess))
      .expect(200);
    const secondPath = API + (second.body.avatarUrl as string);
    await http().get(secondPath).expect(200);
    await http()
      .delete(route)
      .set('Authorization', auth(patientAccess))
      .expect(200);
    await http().get(secondPath).expect(404);
  });

  it('manages doctors and specializations and keeps private fields out of discovery', async () => {
    const specialty = await http()
      .post(API + '/specializations')
      .set('Authorization', auth(adminAccess))
      .send({ name: 'Phase 2 Test ' + runId, slug })
      .expect(201);
    specializationId = specialty.body.id as string;
    const created = await http()
      .post(API + '/admin/doctors')
      .set('Authorization', auth(adminAccess))
      .send({
        name: 'Phase 2 Test Doctor',
        email: doctorEmail,
        password,
        specializationId,
        qualification: 'Demo MD',
        experienceYears: 5,
        biography: 'Fictional fixture',
        consultationFee: '120.00',
        consultationDuration: 30,
      })
      .expect(201);
    doctorId = created.body.id as string;
    doctorAccess = (await login(doctorEmail).expect(200)).body
      .accessToken as string;
    const publicDoctor = await http()
      .get(API + '/doctors/' + doctorId)
      .expect(200);
    expect(publicDoctor.body).toMatchObject({
      consultationFee: '120.00',
      consultationDuration: 30,
    });
    expect(publicDoctor.body).not.toHaveProperty('email');
    expect(publicDoctor.body).not.toHaveProperty('phone');
    await http()
      .delete(API + '/specializations/' + specializationId)
      .set('Authorization', auth(adminAccess))
      .expect(409);
    await http()
      .get(API + '/doctors/' + randomUUID())
      .expect(404);
  });

  it('validates scheduling, excludes time off, and protects active appointments', async () => {
    const date = clinicDate(new Date(), ZONE).add({ days: 2 });
    const at = (time: string) =>
      parseClinicInstant(date.toString() + 'T' + time, ZONE);
    const slotRoute =
      API + '/doctors/' + doctorId + '/slots?days=1&from=' + date.toString();
    const headers = { Authorization: auth(doctorAccess) };
    const period = { dayOfWeek: date.dayOfWeek, startTime: 540, endTime: 660 };
    await http()
      .post(API + '/schedule/periods')
      .set(headers)
      .send({ ...period, dayOfWeek: 0 })
      .expect(400);
    await http()
      .post(API + '/schedule/periods')
      .set(headers)
      .send({ ...period, endTime: 500 })
      .expect(400);
    const saved = await http()
      .post(API + '/schedule/periods')
      .set(headers)
      .send(period)
      .expect(201);
    periodId = saved.body.id as string;
    await http()
      .post(API + '/schedule/periods')
      .set(headers)
      .send({ ...period, startTime: 600 })
      .expect(409);
    await http()
      .post(API + '/schedule/time-off')
      .set(headers)
      .send({
        startAt: at('09:30').toISOString(),
        endAt: at('10:00').toISOString(),
        reason: 'Fictional leave',
      })
      .expect(201);

    const preview = await http().get(slotRoute).expect(200);
    expect(preview.body.scheduledSlots).toContainEqual({
      startAt: at('09:30').toISOString(),
      endAt: at('10:00').toISOString(),
      status: 'UNAVAILABLE',
    });
    expect(
      (preview.body.slots as { startAt: string }[]).map(
        ({ startAt }) => startAt,
      ),
    ).toEqual([
      at('09:00').toISOString(),
      at('10:00').toISOString(),
      at('10:30').toISOString(),
    ]);
    const patient = await prisma.patientProfile.findFirstOrThrow({
      where: { user: { email: patientEmail } },
      select: { id: true },
    });
    await prisma.appointment.create({
      data: {
        patientId: patient.id,
        doctorId,
        startAt: at('10:00'),
        endAt: at('10:30'),
        reason: 'Fictional scheduling fixture',
      },
      select: { id: true },
    });
    await http()
      .delete(API + '/schedule/periods/' + periodId)
      .set(headers)
      .expect(409);
    await http()
      .patch(API + '/schedule')
      .set(headers)
      .send({ consultationDuration: 45 })
      .expect(409);
    await http()
      .post(API + '/schedule/time-off')
      .set(headers)
      .send({
        startAt: at('10:00').toISOString(),
        endAt: at('10:30').toISOString(),
      })
      .expect(409);
    const past = Temporal.PlainDate.from(date)
      .subtract({ days: 10 })
      .toString();
    await http()
      .get(API + '/doctors/' + doctorId + '/slots?from=' + past)
      .expect(400);
  });

  it('rejects inactive accounts immediately and preserves the medical foreign key', async () => {
    await http()
      .patch(API + '/admin/doctors/' + doctorId)
      .set('Authorization', auth(adminAccess))
      .send({ isActive: false })
      .expect(200);
    await login(doctorEmail).expect(401);
    await http()
      .get(API + '/schedule')
      .set('Authorization', auth(doctorAccess))
      .expect(401);
    await http()
      .get(API + '/doctors/' + doctorId)
      .expect(404);
    expect(await prisma.appointment.count({ where: { doctorId } })).toBe(1);
  });

  it('does not create a session when an account is deactivated during login', async () => {
    const patient = await prisma.user.findUniqueOrThrow({
      where: { email: patientEmail },
      select: { id: true },
    });
    const scope = { userId: patient.id };
    const before = await prisma.refreshToken.count({ where: scope });
    const jwt = app.get(JwtService);
    const sign = jwt.signAsync.bind(jwt);
    const signer = jest
      .spyOn(jwt, 'signAsync')
      .mockImplementationOnce(async (payload, options) => {
        await prisma.user.update({
          where: { id: patient.id },
          data: { isActive: false },
        });
        return sign(payload, options);
      });
    try {
      await login(patientEmail).expect(401);
      expect(await prisma.refreshToken.count({ where: scope })).toBe(before);
    } finally {
      signer.mockRestore();
      await prisma.user.update({
        where: { id: patient.id },
        data: { isActive: true },
      });
    }
  });

  it('limits repeated avatar uploads per authenticated account', async () => {
    const upload = () =>
      http()
        .post(API + '/users/me/avatar')
        .set('Authorization', auth(adminAccess));
    for (let attempt = 0; attempt < 8; attempt++) {
      await upload().expect(400);
    }
    await upload().expect(429);
  });
});
