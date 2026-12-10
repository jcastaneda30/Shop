import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  type Message,
} from '@aws-sdk/client-sqs';
import { Logger } from '@nestjs/common';
import { err, ok } from '../../../shared/domain/result';
import type { HandlePaymentEventUseCase } from '../../application/use-cases/handle-payment-event-use-case';
import {
  SqsPaymentEventsConsumer,
  type QueueClient,
} from './sqs-payment-events-consumer';

const QUEUE_URL = 'http://localhost:4566/000000000000/payment-events';
const message: Message = { Body: '{"event":"x"}', ReceiptHandle: 'r-1' };

describe('SqsPaymentEventsConsumer', () => {
  const send = jest.fn<Promise<unknown>, [unknown, unknown?]>();
  const destroy = jest.fn();
  const execute = jest.fn<
    ReturnType<HandlePaymentEventUseCase['execute']>,
    [string]
  >();
  const sleep = jest.fn<Promise<void>, [number]>();
  const sqs: QueueClient = { send, destroy };
  const useCase = { execute } as unknown as HandlePaymentEventUseCase;
  const consumer = () =>
    new SqsPaymentEventsConsumer(sqs, QUEUE_URL, useCase, sleep);

  const commands = () => send.mock.calls.map(([command]) => command);
  const deletes = () =>
    commands().filter((command) => command instanceof DeleteMessageCommand);
  const receiving = (messages: Message[]) =>
    send.mockImplementation((command) =>
      Promise.resolve(
        command instanceof ReceiveMessageCommand ? { Messages: messages } : {},
      ),
    );

  let warn: jest.SpyInstance;
  let logError: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    sleep.mockResolvedValue();
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  it('long-polls the queue and deletes a message once it is handled', async () => {
    receiving([message]);
    execute.mockResolvedValue(
      ok({ outcome: 'FINALIZED', transactionId: 't1', status: 'APPROVED' }),
    );

    await consumer().pollOnce();

    expect(commands()[0]).toBeInstanceOf(ReceiveMessageCommand);
    expect((commands()[0] as ReceiveMessageCommand).input).toEqual({
      QueueUrl: QUEUE_URL,
      WaitTimeSeconds: 20,
      MaxNumberOfMessages: 10,
      VisibilityTimeout: 30,
    });
    expect(execute).toHaveBeenCalledWith('{"event":"x"}');
    expect(deletes()[0].input).toEqual({
      QueueUrl: QUEUE_URL,
      ReceiptHandle: 'r-1',
    });
  });

  it('keeps a message whose handling failed with a retryable error', async () => {
    receiving([message]);
    execute.mockResolvedValue(err({ code: 'PAYMENT_GATEWAY_UNAVAILABLE' }));

    await consumer().pollOnce();

    expect(deletes()).toHaveLength(0);
  });

  it('keeps a message whose handling threw, without stopping', async () => {
    receiving([message]);
    execute.mockRejectedValue(new Error('database down'));

    await expect(consumer().pollOnce()).resolves.toBeUndefined();
    expect(deletes()).toHaveLength(0);
  });

  it('deletes an invalid event at once and warns', async () => {
    receiving([message]);
    execute.mockResolvedValue(
      err({ code: 'INVALID_PAYMENT_EVENT', reason: 'bad checksum' }),
    );

    await consumer().pollOnce();

    expect(deletes()).toHaveLength(1);
    expect(warn).toHaveBeenCalled();
  });

  it('logs an error naming a transaction that needs manual review', async () => {
    receiving([message]);
    execute.mockResolvedValue(
      ok({ outcome: 'NEEDS_MANUAL_REVIEW', transactionId: 't1' }),
    );

    await consumer().pollOnce();

    expect(logError).toHaveBeenCalledWith(expect.stringContaining('t1'));
    expect(deletes()).toHaveLength(1);
  });

  it('waits 5 s and carries on when SQS itself fails', async () => {
    send.mockRejectedValue(new Error('connection refused'));

    await expect(consumer().pollOnce()).resolves.toBeUndefined();
    expect(sleep).toHaveBeenCalledWith(5000);
  });

  it('does not start without a queue URL', () => {
    new SqsPaymentEventsConsumer(
      sqs,
      undefined,
      useCase,
      sleep,
    ).onApplicationBootstrap();

    expect(send).not.toHaveBeenCalled();
  });

  it('polls until shutdown, then stops and closes the client', async () => {
    // Like a real long poll, an empty receive answers on a later tick, not in the same microtask.
    send.mockImplementation(
      () => new Promise((resolve) => setImmediate(() => resolve({}))),
    );
    const running = consumer();

    running.onApplicationBootstrap();
    await new Promise((resolve) => setImmediate(resolve));
    await running.onApplicationShutdown();
    const receivesAtShutdown = send.mock.calls.length;
    await new Promise((resolve) => setImmediate(resolve));

    expect(receivesAtShutdown).toBeGreaterThan(0);
    expect(send.mock.calls).toHaveLength(receivesAtShutdown);
    expect(destroy).toHaveBeenCalled();
  });
});
