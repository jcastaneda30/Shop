import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  SendMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { PAYMENT_GATEWAY } from '../src/checkout/domain/ports/payment-gateway';
import { PrismaService } from '../src/shared/infrastructure/prisma/prisma.service';
import {
  PRODUCTS,
  postTransaction,
  purchaseBody,
  registerCustomer,
  type TransactionBody,
} from './support/checkout-helpers';
import { createTestApp } from './support/create-test-app';
import { FakePaymentGateway } from './support/fake-payment-gateway';
import { aSignedPaymentEvent } from './support/payment-event-fixtures';

/** Runs the real SQS consumer against LocalStack, on a queue of its own. */
describe('Payment events (e2e)', () => {
  const sqs = new SQSClient({
    region: process.env.AWS_REGION,
    endpoint: process.env.AWS_ENDPOINT_URL,
  });
  const gateway = new FakePaymentGateway();
  let queueUrl: string;
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let customerId: string;

  beforeAll(async () => {
    const created = await sqs.send(
      new CreateQueueCommand({
        QueueName: `payment-events-e2e-${randomUUID()}`,
      }),
    );
    if (!created.QueueUrl)
      throw new Error('LocalStack did not create the queue');
    queueUrl = created.QueueUrl;
    process.env.PAYMENT_EVENTS_QUEUE_URL = queueUrl;
    app = await createTestApp((builder) =>
      builder.overrideProvider(PAYMENT_GATEWAY).useValue(gateway),
    );
    prisma = app.get(PrismaService);
    customerId = await registerCustomer(app);
  });

  afterAll(async () => {
    await app.close();
    delete process.env.PAYMENT_EVENTS_QUEUE_URL;
    await sqs.send(new DeleteQueueCommand({ QueueUrl: queueUrl }));
    sqs.destroy();
  });

  const waitUntil = async (check: () => Promise<boolean>) => {
    const deadline = Date.now() + 10_000;
    while (!(await check())) {
      if (Date.now() > deadline) throw new Error('Timed out after 10 s');
      await delay(100);
    }
  };
  const queueIsEmpty = async () => {
    const { Attributes } = await sqs.send(
      new GetQueueAttributesCommand({
        QueueUrl: queueUrl,
        AttributeNames: [
          'ApproximateNumberOfMessages',
          'ApproximateNumberOfMessagesNotVisible',
        ],
      }),
    );
    return (
      Attributes?.ApproximateNumberOfMessages === '0' &&
      Attributes.ApproximateNumberOfMessagesNotVisible === '0'
    );
  };
  const sendEvent = (event: object) =>
    sqs.send(
      new SendMessageCommand({
        QueueUrl: queueUrl,
        MessageBody: JSON.stringify(event),
      }),
    );
  const purchase = async () =>
    (
      await postTransaction(app, purchaseBody(PRODUCTS.hub, customerId)).expect(
        201,
      )
    ).body as TransactionBody;
  const eventFor = (transaction: TransactionBody, secret?: string) =>
    aSignedPaymentEvent({
      id: `ext-${transaction.reference}`,
      reference: transaction.reference,
      status: 'APPROVED',
      secret: secret ?? process.env.PAYMENT_GATEWAY_EVENTS_SECRET,
    });
  // Read straight from the database: GET /transactions/:id would sync on read.
  const storedStatus = async (id: string) =>
    (await prisma.transaction.findUnique({ where: { id } }))?.status;
  const deliveriesOf = (transactionId: string) =>
    prisma.delivery.count({ where: { transactionId } });

  it('finalizes a transaction from a signed event, once even if the event comes twice', async () => {
    const transaction = await purchase();
    gateway.scriptStatus(
      `ext-${transaction.reference}`,
      'APPROVED',
      null,
      transaction.reference,
    );

    await sendEvent(eventFor(transaction));
    await waitUntil(
      async () => (await storedStatus(transaction.id)) === 'APPROVED',
    );
    await waitUntil(queueIsEmpty);
    expect(await deliveriesOf(transaction.id)).toBe(1);

    await sendEvent(eventFor(transaction));
    await waitUntil(queueIsEmpty);
    expect(await deliveriesOf(transaction.id)).toBe(1);
  });

  it('discards a forged event without changing the transaction', async () => {
    const transaction = await purchase();
    gateway.scriptStatus(`ext-${transaction.reference}`, 'APPROVED');

    await sendEvent(eventFor(transaction, 'forged-secret'));
    await waitUntil(queueIsEmpty);

    expect(await storedStatus(transaction.id)).toBe('PENDING');
    expect(await deliveriesOf(transaction.id)).toBe(0);
  });
});
