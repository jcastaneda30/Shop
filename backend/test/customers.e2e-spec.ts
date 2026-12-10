import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './support/create-test-app';

type CustomerBody = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
};

describe('Customers (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const register = (body: object) =>
    request(app.getHttpServer()).post('/customers').send(body);
  // A fresh email per run keeps the test independent of earlier runs.
  const email = `jane.${randomUUID()}@example.com`;

  it('creates with 201, then updates the same email with 200 and the same ID', async () => {
    const created = await register({
      fullName: 'Jane Doe',
      email,
      phone: '+573001234567',
    }).expect(201);
    const createdBody = created.body as CustomerBody;
    expect(createdBody).toEqual({
      id: expect.any(String) as string,
      fullName: 'Jane Doe',
      email: 'j***@example.com',
      phone: '*********4567',
    });

    const updated = await register({
      fullName: 'Jane Smith',
      email: email.toUpperCase(),
      phone: '3009998877',
    }).expect(200);
    expect(updated.body).toEqual({
      ...createdBody,
      fullName: 'Jane Smith',
      phone: '******8877',
    });

    const read = await request(app.getHttpServer())
      .get(`/customers/${createdBody.id}`)
      .expect(200);
    expect(read.body).toEqual(updated.body);
  });

  it('two concurrent first registrations of an email create one customer', async () => {
    const shared = `race.${randomUUID()}@example.com`;
    const body = { fullName: 'Race Doe', email: shared, phone: '3001234567' };

    const [first, second] = await Promise.all([register(body), register(body)]);

    expect([first.status, second.status].sort()).toEqual([200, 201]);
    expect((first.body as CustomerBody).id).toBe(
      (second.body as CustomerBody).id,
    );
  });

  it.each([
    [
      'an invalid email',
      { fullName: 'Jane Doe', email: 'nope', phone: '3001234567' },
    ],
    [
      'an extra field',
      { fullName: 'Jane Doe', email, phone: '3001234567', isAdmin: true },
    ],
  ])(
    'rejects %s with 400 VALIDATION_ERROR and the fields',
    async (_case, body) => {
      const response = await register(body).expect(400);

      expect(response.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: { fields: expect.any(Array) as unknown },
      });
    },
  );

  it('GET /customers/:id answers 404 for an unknown ID and 400 for a malformed one', async () => {
    const unknown = await request(app.getHttpServer())
      .get(`/customers/${randomUUID()}`)
      .expect(404);
    expect(unknown.body).toMatchObject({ code: 'CUSTOMER_NOT_FOUND' });
    await request(app.getHttpServer()).get('/customers/nope').expect(400);
  });
});
