import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PAYMENT_GATEWAY } from '../src/checkout/domain/ports/payment-gateway';
import {
  ACCEPTANCE_TOKENS,
  FakePaymentGateway,
  TOKENIZATION_KEY,
} from './support/fake-payment-gateway';
import { createTestApp } from './support/create-test-app';

describe('Checkout (e2e)', () => {
  let app: INestApplication<App>;
  const gateway = new FakePaymentGateway();

  beforeAll(async () => {
    app = await createTestApp((builder) =>
      builder.overrideProvider(PAYMENT_GATEWAY).useValue(gateway),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /checkout/config returns the public config and no secret', async () => {
    const response = await request(app.getHttpServer())
      .get('/checkout/config')
      .expect(200);

    expect(response.body).toEqual({
      publicKey: process.env.PAYMENT_GATEWAY_PUBLIC_KEY,
      tokenizationKey: TOKENIZATION_KEY,
      currency: 'COP',
      baseFeeInCents: Number(process.env.BASE_FEE_IN_CENTS),
      deliveryFeeInCents: Number(process.env.DELIVERY_FEE_IN_CENTS),
      acceptance: ACCEPTANCE_TOKENS,
    });
    expect(JSON.stringify(response.body)).not.toContain(
      process.env.PAYMENT_GATEWAY_PRIVATE_KEY,
    );
  });

  it('answers 502 PAYMENT_GATEWAY_UNAVAILABLE when the gateway is down', async () => {
    gateway.failAcceptanceTokens();

    const response = await request(app.getHttpServer())
      .get('/checkout/config')
      .expect(502);

    expect(response.body).toMatchObject({
      code: 'PAYMENT_GATEWAY_UNAVAILABLE',
    });
  });
});
