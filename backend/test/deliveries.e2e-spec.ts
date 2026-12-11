import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PAYMENT_GATEWAY } from '../src/checkout/domain/ports/payment-gateway';
import {
  PRODUCTS,
  postTransaction,
  purchaseBody,
  registerCustomer,
  type TransactionBody,
} from './support/checkout-helpers';
import { createTestApp } from './support/create-test-app';
import { FakePaymentGateway } from './support/fake-payment-gateway';

describe('Deliveries (e2e)', () => {
  let app: INestApplication<App>;
  let customerId: string;
  const gateway = new FakePaymentGateway();
  const get = (path: string) => request(app.getHttpServer()).get(path);

  beforeAll(async () => {
    app = await createTestApp((builder) =>
      builder.overrideProvider(PAYMENT_GATEWAY).useValue(gateway),
    );
    customerId = await registerCustomer(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const syncedTransaction = async (status: 'APPROVED' | 'DECLINED') => {
    const created = await postTransaction(
      app,
      purchaseBody(PRODUCTS.hub, customerId),
    ).expect(201);
    const transaction = created.body as TransactionBody;
    gateway.scriptStatus(`ext-${transaction.reference}`, status);
    const synced = await get(`/transactions/${transaction.id}`).expect(200);
    return synced.body as TransactionBody;
  };

  it('an approved transaction has one delivery, the same by both routes, with a masked phone', async () => {
    const transaction = await syncedTransaction('APPROVED');

    const byTransaction = await get(
      `/transactions/${transaction.id}/delivery`,
    ).expect(200);
    const byId = await get(`/deliveries/${transaction.deliveryId}`).expect(200);

    expect(byId.body).toEqual(byTransaction.body);
    expect(byId.body).toMatchObject({
      id: transaction.deliveryId,
      transactionId: transaction.id,
      status: 'PENDING',
      recipientPhone: '*********4567',
      country: 'CO',
    });
  });

  it('a declined transaction has no delivery', async () => {
    const transaction = await syncedTransaction('DECLINED');

    const response = await get(
      `/transactions/${transaction.id}/delivery`,
    ).expect(404);

    expect(response.body).toMatchObject({ code: 'DELIVERY_NOT_FOUND' });
  });

  it.each([
    ['/deliveries/', 'DELIVERY_NOT_FOUND'],
    ['/transactions/', 'TRANSACTION_NOT_FOUND'],
  ])(
    '%s with an unknown ID answers 404 %s, and 400 when malformed',
    async (prefix, code) => {
      const path =
        prefix === '/deliveries/'
          ? (id: string) => `/deliveries/${id}`
          : (id: string) => `/transactions/${id}/delivery`;

      const unknown = await get(path(randomUUID())).expect(404);
      expect(unknown.body).toMatchObject({ code });
      await get(path('nope')).expect(400);
    },
  );
});
