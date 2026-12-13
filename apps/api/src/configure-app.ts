import { API_PREFIX, APP_NAME } from '@careflow/shared';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

import { HttpExceptionFilter } from './common/filters/http-exception-filter';
import type { Environment } from './config/environment';

export function configureApp(app: INestApplication) {
  const config = app.get<ConfigService<Environment, true>>(ConfigService);
  const swagger = config.get('SWAGGER_ENABLED', { infer: true });
  const enableSwagger =
    swagger === undefined
      ? config.get('NODE_ENV', { infer: true }) === 'development'
      : swagger === 'true';

  app.use(helmet());
  app.enableCors({
    origin: config.get('FRONTEND_ORIGIN', { infer: true }),
    credentials: true,
  });
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  if (enableSwagger) {
    const options = new DocumentBuilder()
      .setTitle(APP_NAME)
      .setVersion('1')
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
