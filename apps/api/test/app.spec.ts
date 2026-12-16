import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { configureApp } from '../src/configure-app';
import { validateEnvironment } from '../src/config/environment';

describe('CareFlow API foundation', () => {
  const originalEnvironment = process.env;
  let app: INestApplication;

  beforeAll(async () => {
    process.env = {
      ...originalEnvironment,
      NODE_ENV: 'development',
      DATABASE_URL:
        'mysql://placeholder:placeholder@127.0.0.1:43306/careflow?acquireTimeout=800',
      FRONTEND_ORIGIN: 'http://localhost:3000',
      SWAGGER_ENABLED: '',
    };
    delete process.env.SWAGGER_ENABLED;
    process.env.JWT_ACCESS_SECRET = 'test-access-secret'.repeat(3);
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret'.repeat(3);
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
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnvironment;
  });

  it('serves the versioned liveness endpoint with CORS and security headers', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:3000')
      .expect('Access-Control-Allow-Origin', 'http://localhost:3000')
      .expect('X-Content-Type-Options', 'nosniff')
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual({
          name: 'CareFlow',
          status: 'ok',
          timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        });
      });
  });

  it('returns a sanitized error for an unknown route', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/unknown')
      .expect(404)
      .expect((response) => {
        expect(response.body).toEqual({
          statusCode: 404,
          message: 'Resource not found',
          timestamp: expect.any(String),
        });
      });
  });

  it('requires explicit HTTPS frontend origins in production', () => {
    expect(() =>
      validateEnvironment({
        ...process.env,
        NODE_ENV: 'production',
        FRONTEND_ORIGIN: 'https://careflow.example,http://localhost:3000',
      }),
    ).toThrow('FRONTEND_ORIGIN');
    expect(
      validateEnvironment({
        ...process.env,
        NODE_ENV: 'production',
        FRONTEND_ORIGIN: 'https://careflow.example',
      }).FRONTEND_ORIGIN,
    ).toEqual(['https://careflow.example']);
  });

  it('keeps liveness available and returns a sanitized 503 during a database outage', async () => {
    await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    for (const result of await Promise.all([
      request(app.getHttpServer()).get('/api/v1/health/ready').expect(503),
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Origin', 'http://localhost:3000')
        .send({ email: 'patient@example.com', password: 'fictional-password' })
        .expect(503),
    ])) {
      expect(result.body).toEqual({
        statusCode: 503,
        message: 'CareFlow is temporarily unavailable. Please try again.',
        timestamp: expect.any(String),
      });
    }
  });

  it('publishes Swagger and its OpenAPI schema in development', async () => {
    await request(app.getHttpServer()).get('/api/docs/').expect(200);
    await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200)
      .expect((response) => {
        expect(response.body.paths).toHaveProperty(['/api/v1/health', 'get']);
      });
  });
});
