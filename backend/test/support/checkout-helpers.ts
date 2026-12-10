import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { SHIPPING_ADDRESS } from './transaction-fixtures';

export const PRODUCTS = {
  // Not used by the product e2e tests, so their stock can change here.
  speaker: '6f1c1f9e-6f5e-4a51-9a59-000000000004',
  hub: '6f1c1f9e-6f5e-4a51-9a59-000000000006',
  laptopStandWithOneUnit: '6f1c1f9e-6f5e-4a51-9a59-000000000008',
  powerBank: '6f1c1f9e-6f5e-4a51-9a59-000000000017',
} as const;

export type TransactionBody = {
  id: string;
  reference: string;
  status: string;
  statusMessage: string | null;
  deliveryId: string | null;
  totalInCents: number;
};

export async function registerCustomer(
  app: INestApplication<App>,
): Promise<string> {
  const response = await request(app.getHttpServer())
    .post('/customers')
    .send({
      fullName: 'Jane Doe',
      email: `jane.${randomUUID()}@example.com`,
      phone: '+573001234567',
    })
    .expect(201);
  return (response.body as { id: string }).id;
}

export const purchaseBody = (
  productId: string,
  customerId: string,
  quantity = 1,
) => ({
  productId,
  quantity,
  customerId,
  shippingAddress: SHIPPING_ADDRESS,
  payment: {
    cardToken: 'tok_test_e2e',
    installments: 1,
    acceptanceToken: 'acc-1',
    personalDataAuthToken: 'acc-2',
  },
});

export const postTransaction = (
  app: INestApplication<App>,
  body: object,
  idempotencyKey: string | null = randomUUID(),
) => {
  const call = request(app.getHttpServer()).post('/transactions');
  return (
    idempotencyKey ? call.set('Idempotency-Key', idempotencyKey) : call
  ).send(body);
};

export async function stockOf(
  app: INestApplication<App>,
  productId: string,
): Promise<number> {
  const response = await request(app.getHttpServer())
    .get(`/products/${productId}`)
    .expect(200);
  return (response.body as { stock: number }).stock;
}
