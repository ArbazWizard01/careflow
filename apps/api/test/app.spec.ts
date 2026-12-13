import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { configureApp } from '../src/configure-app';

describe('CareFlow API foundation', () => {
  const originalEnvironment = process.env;
  let app: INestApplication;

  beforeAll(async () => {
    process.env = {
      ...originalEnvironment,
      NODE_ENV: 'development',
      DATABASE_URL: 'mysql://placeholder:placeholder@127.0.0.1:3306/careflow',
      FRONTEND_ORIGIN: 'http://localhost:3000',
      SWAGGER_ENABLED: '',
    };
    delete process.env.SWAGGER_ENABLED;
    delete process.env.JWT_ACCESS_SECRET;
    delete process.env.JWT_REFRESH_SECRET;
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
