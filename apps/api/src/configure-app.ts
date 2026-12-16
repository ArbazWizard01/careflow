import { API_PREFIX, APP_NAME } from '@careflow/shared';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import type { Express } from 'express';

import {
  HttpExceptionFilter,
  PublicHttpException,
} from './common/filters/http-exception-filter';
import type { Environment } from './config/environment';

export function configureApp(app: INestApplication) {
  const config = app.get<ConfigService<Environment, true>>(ConfigService);
  const swagger = config.get('SWAGGER_ENABLED', { infer: true });
  const enableSwagger =
    swagger === undefined
      ? config.get('NODE_ENV', { infer: true }) === 'development'
      : swagger === 'true';

  const proxyHops = config.get('TRUST_PROXY_HOPS', { infer: true });
  if (proxyHops > 0) {
    const express: Express = app.getHttpAdapter().getInstance();
    express.set('trust proxy', proxyHops);
  }
  app.use(helmet());
  app.enableCors({
    origin: config.get('FRONTEND_ORIGIN', { infer: true }),
    credentials: true,
    exposedHeaders: ['Retry-After'],
  });
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      validationError: { target: false, value: false },
      exceptionFactory: (errors) => {
        const fields = errors
          .filter(
            (error) =>
              !error.constraints?.whitelistValidation &&
              /^[a-z][a-zA-Z0-9]+$/.test(error.property),
          )
          .map((error) => error.property);
        return new PublicHttpException(
          fields.length
            ? 'Check these fields: ' + [...new Set(fields)].join(', ') + '.'
            : 'Invalid or unsupported request fields.',
          400,
        );
      },
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  if (enableSwagger) {
    const options = new DocumentBuilder()
      .setTitle(APP_NAME)
      .setVersion('1')
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      'api/docs',
      app,
      () => SwaggerModule.createDocument(app, options),
      {
        jsonDocumentUrl: 'api/docs-json',
        yamlDocumentUrl: 'api/docs-yaml',
      },
    );
  }
  return config;
}
