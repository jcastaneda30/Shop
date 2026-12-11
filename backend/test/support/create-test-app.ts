import type { App } from 'supertest/types';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/configure-app';
import {
  APP_CONFIG,
  type AppConfig,
} from '../../src/shared/infrastructure/config/app-config';

/** Boots the real app with the production HTTP setup. `override` swaps providers, such as the payment gateway. */
export async function createTestApp(
  override: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<INestApplication<App>> {
  const moduleRef = await override(
    Test.createTestingModule({ imports: [AppModule] }),
  ).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app, app.get<AppConfig>(APP_CONFIG));
  await app.init();
  return app;
}
