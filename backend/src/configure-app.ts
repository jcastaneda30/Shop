import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { AppConfig } from './shared/infrastructure/config/app-config';
import { AllExceptionsFilter } from './shared/infrastructure/http/all-exceptions.filter';
import { setupSwagger } from './shared/infrastructure/http/swagger';
import { validationExceptionFactory } from './shared/infrastructure/http/validation-exception-factory';

/** Global HTTP setup, shared by main.ts and the e2e tests. */
export function configureApp(app: INestApplication, config: AppConfig): void {
  (app as NestExpressApplication).disable('x-powered-by');
  app.use(helmet());
  app.enableCors({
    origin: config.corsOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Idempotency-Key'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  // The SQS consumer and the stock release job stop cleanly on shutdown.
  app.enableShutdownHooks();
  setupSwagger(app);
}
