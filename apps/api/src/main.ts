import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { abortOnError: false });
  app.enableShutdownHooks();
  const config = configureApp(app);
  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');
}

void bootstrap().catch((error: unknown) => {
  const message =
    error instanceof Error &&
    error.message.startsWith('Invalid CareFlow environment')
      ? error.message
      : 'CareFlow failed to start';
  Logger.error(message, 'Bootstrap');
  process.exitCode = 1;
});
