import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { PAYMENT_GATEWAY } from '../src/checkout/domain/ports/payment-gateway';
import {
  PRODUCTS,
  postTransaction,
  purchaseBody,
  registerCustomer,
  stockOf,
  type TransactionBody,
} from './support/checkout-helpers';
import { createTestApp } from './support/create-test-app';
import { FakePaymentGateway } from './support/fake-payment-gateway';

describe('Transactions (e2e)', () => {
  let app: INestApplication<App>;
  let customerId: string;
  const gateway = new FakePaymentGateway();

  beforeAll(async () => {
    app = await createTestApp((builder) =>
      builder.overrideProvider(PAYMENT_GATEWAY).useValue(gateway),
    );
    customerId = await registerCustomer(app);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    gateway.nextPayment = null;
  });

  const paymentsFor = (reference: string) =>
    gateway.createdPayments.filter(
      (payment) => payment.reference === reference,
    );

  describe('POST /transactions', () => {
    it('creates a PENDING transaction and reserves the stock', async () => {
      const stockBefore = await stockOf(app, PRODUCTS.speaker);

      const response = await postTransaction(
        app,
        purchaseBody(PRODUCTS.speaker, customerId, 2),
      ).expect(201);

      const transaction = response.body as TransactionBody;
      expect(transaction).toMatchObject({
        status: 'PENDING',
        deliveryId: null,
      });
      expect(transaction.reference).toMatch(/^TX-\d{8}-[A-Z2-7]{12}$/);
      expect(await stockOf(app, PRODUCTS.speaker)).toBe(stockBefore - 2);
      expect(paymentsFor(transaction.reference)).toHaveLength(1);
    });

    it('replays the same key and body with 200, without a second gateway call', async () => {
      const key = randomUUID();
      const body = purchaseBody(PRODUCTS.speaker, customerId);
      const first = await postTransaction(app, body, key).expect(201);

      const second = await postTransaction(app, body, key).expect(200);

      expect((second.body as TransactionBody).id).toBe(
        (first.body as TransactionBody).id,
      );
      expect(
        paymentsFor((first.body as TransactionBody).reference),
      ).toHaveLength(1);
    });

    it('a double click (same key twice in parallel) creates one transaction and calls the gateway once', async () => {
      const key = randomUUID();
      const body = purchaseBody(PRODUCTS.hub, customerId);

      const responses = await Promise.all([
        postTransaction(app, body, key),
        postTransaction(app, body, key),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 201,
      ]);
      const [first, second] = responses.map(
        (response) => response.body as TransactionBody,
      );
      expect(first.id).toBe(second.id);
      expect(paymentsFor(first.reference)).toHaveLength(1);
    });

    it('the same key with a different body answers 409 IDEMPOTENCY_KEY_REUSED', async () => {
      const key = randomUUID();
      await postTransaction(
        app,
        purchaseBody(PRODUCTS.speaker, customerId),
        key,
      ).expect(201);

      const response = await postTransaction(
        app,
        purchaseBody(PRODUCTS.speaker, customerId, 2),
        key,
      ).expect(409);

      expect(response.body).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    });

    it('two purchases of the last unit at the same time: one wins, the stock ends at 0, the loser never reaches the gateway', async () => {
      const paymentsBefore = gateway.createdPayments.length;
      const body = purchaseBody(PRODUCTS.laptopStandWithOneUnit, customerId);

      const responses = await Promise.all([
        postTransaction(app, body),
        postTransaction(app, body),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
      const conflict = responses.find((response) => response.status === 409);
      expect(conflict?.body).toMatchObject({
        code: 'INSUFFICIENT_STOCK',
        details: { availableStock: 0 },
      });
      expect(await stockOf(app, PRODUCTS.laptopStandWithOneUnit)).toBe(0);
      expect(gateway.createdPayments.length - paymentsBefore).toBe(1);
    });

    it('a rejected payment is stored as ERROR with the reason', async () => {
      gateway.nextPayment = {
        ok: false,
        error: {
          code: 'PAYMENT_REJECTED',
          reason: 'The token was already used',
        },
      };

      const response = await postTransaction(
        app,
        purchaseBody(PRODUCTS.speaker, customerId),
      ).expect(201);

      expect(response.body).toMatchObject({
        status: 'ERROR',
        statusMessage: 'The token was already used',
      });
    });

    it.each([
      [
        'an amount in the body',
        (body: object) => ({ ...body, totalInCents: 1 }),
      ],
      [
        'an invalid nested address',
        (body: ReturnType<typeof purchaseBody>) => ({
          ...body,
          shippingAddress: { ...body.shippingAddress, country: 'US' },
        }),
      ],
    ])('rejects %s with 400 VALIDATION_ERROR', async (_case, change) => {
      const response = await postTransaction(
        app,
        change(purchaseBody(PRODUCTS.speaker, customerId)),
      ).expect(400);

      expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it.each([null, 'not-a-uuid'])(
      'answers 400 IDEMPOTENCY_KEY_REQUIRED for the key %p',
      async (key) => {
        const response = await postTransaction(
          app,
          purchaseBody(PRODUCTS.speaker, customerId),
          key,
        ).expect(400);

        expect(response.body).toMatchObject({
          code: 'IDEMPOTENCY_KEY_REQUIRED',
        });
      },
    );

    it.each([
      ['PRODUCT_NOT_FOUND', () => purchaseBody(randomUUID(), customerId)],
      [
        'CUSTOMER_NOT_FOUND',
        () => purchaseBody(PRODUCTS.speaker, randomUUID()),
      ],
    ])('answers 404 %s', async (code, body) => {
      const response = await postTransaction(app, body()).expect(404);

      expect(response.body).toMatchObject({ code });
    });
  });
});
