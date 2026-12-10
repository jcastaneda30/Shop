import { setTimeout as delay } from 'node:timers/promises';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PAYMENT_GATEWAY } from '../src/checkout/domain/ports/payment-gateway';
import { err } from '../src/shared/domain/result';
import { PrismaService } from '../src/shared/infrastructure/prisma/prisma.service';
import { ReleaseStockUseCase } from '../src/transactions/application/use-cases/release-stock-use-case';
import {
  PRODUCTS,
  postTransaction,
  purchaseBody,
  registerCustomer,
  stockOf,
  type TransactionBody,
} from './support/checkout-helpers';
import { createTestApp } from './support/create-test-app';
import {
  FakePaymentGateway,
  UNAVAILABLE,
} from './support/fake-payment-gateway';

/** Runs the real stock release job on a short interval. */
describe('Stock release job (e2e)', () => {
  const gateway = new FakePaymentGateway();
  const product = PRODUCTS.powerBank;
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let customerId: string;

  beforeAll(async () => {
    process.env.STOCK_RELEASE_INTERVAL_MS = '200';
    app = await createTestApp((builder) =>
      builder.overrideProvider(PAYMENT_GATEWAY).useValue(gateway),
    );
    prisma = app.get(PrismaService);
    customerId = await registerCustomer(app);
  });

  afterAll(async () => {
    await app.close();
    process.env.STOCK_RELEASE_INTERVAL_MS = String(60 * 60 * 1000);
  });

  beforeEach(() => {
    gateway.nextPayment = null;
  });

  const waitUntil = async (check: () => Promise<boolean>) => {
    const deadline = Date.now() + 3_000;
    while (!(await check())) {
      if (Date.now() > deadline) throw new Error('Timed out after 3 s');
      await delay(50);
    }
  };
  const stored = (id: string) =>
    prisma.transaction.findUniqueOrThrow({ where: { id } });
  const purchase = async (quantity: number) =>
    (
      await postTransaction(
        app,
        purchaseBody(product, customerId, quantity),
      ).expect(201)
    ).body as TransactionBody;
  const decline = async (transaction: TransactionBody) => {
    gateway.scriptStatus(`ext-${transaction.reference}`, 'DECLINED');
    await request(app.getHttpServer())
      .get(`/transactions/${transaction.id}`)
      .expect(200);
    return transaction;
  };

  it('returns the stock of a declined payment within a few seconds', async () => {
    const stockBefore = await stockOf(app, product);
    const transaction = await purchase(2);
    expect(await stockOf(app, product)).toBe(stockBefore - 2);
    await decline(transaction);

    await waitUntil(async () => (await stockOf(app, product)) === stockBefore);

    expect((await stored(transaction.id)).stockReleasedAt).not.toBeNull();
  });

  it('returns the stock once, even with runs racing the job', async () => {
    const stockBefore = await stockOf(app, product);
    const transaction = await decline(await purchase(1));
    const releaseStock = app.get(ReleaseStockUseCase);

    await Promise.all([1, 2, 3].map(() => releaseStock.execute(new Date())));
    await waitUntil(
      async () => (await stored(transaction.id)).stockReleasedAt !== null,
    );
    await delay(500); // a few more job runs

    expect(await stockOf(app, product)).toBe(stockBefore);
  });

  it('expires a payment the gateway never confirmed after one more TTL, and returns its stock', async () => {
    const stockBefore = await stockOf(app, product);
    gateway.nextPayment = err(UNAVAILABLE);
    const transaction = await purchase(1);
    const twoTtlsAgo = new Date(Date.now() - 31 * 60_000);
    await prisma.transaction.update({
      where: { id: transaction.id },
      data: { expiresAt: twoTtlsAgo },
    });

    await waitUntil(async () => (await stockOf(app, product)) === stockBefore);

    expect(await stored(transaction.id)).toMatchObject({
      status: 'ERROR',
      statusMessage: 'EXPIRED_UNCONFIRMED',
    });
  });
});
