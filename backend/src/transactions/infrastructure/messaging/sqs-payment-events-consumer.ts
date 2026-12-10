import { setTimeout as delay } from 'node:timers/promises';
import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  type Message,
  type SQSClient,
} from '@aws-sdk/client-sqs';
import {
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { HandlePaymentEventUseCase } from '../../application/use-cases/handle-payment-event-use-case';

export type QueueClient = Pick<SQSClient, 'send' | 'destroy'>;

const SQS_FAILURE_BACKOFF_MS = 5000;

/**
 * Driving adapter of UC-11: long-polls the `payment-events` queue and runs the
 * use case for each message. A handled or invalid message is deleted; any
 * other failure leaves it in the queue, so SQS delivers it again and, after 5
 * receives, moves it to the dead-letter queue.
 */
export class SqsPaymentEventsConsumer
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(SqsPaymentEventsConsumer.name);
  private readonly stopping = new AbortController();
  private running = false;
  private loop: Promise<void> = Promise.resolve();

  constructor(
    private readonly sqs: QueueClient,
    private readonly queueUrl: string | undefined,
    private readonly handlePaymentEvent: HandlePaymentEventUseCase,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      delay(ms, undefined, { signal: this.stopping.signal }).catch(
        () => undefined,
      ),
  ) {}

  onApplicationBootstrap(): void {
    if (!this.queueUrl) {
      this.logger.log('PAYMENT_EVENTS_QUEUE_URL is not set: consumer disabled');
      return;
    }
    this.running = true;
    this.loop = this.run();
  }

  /** Stops waiting for new messages, lets the current batch finish, then closes the client. */
  async onApplicationShutdown(): Promise<void> {
    this.running = false;
    this.stopping.abort();
    await this.loop;
    this.sqs.destroy();
  }

  /** Receives one batch and handles each message. Never throws. */
  async pollOnce(): Promise<void> {
    let messages: Message[];
    try {
      const received = await this.sqs.send(
        new ReceiveMessageCommand({
          QueueUrl: this.queueUrl,
          WaitTimeSeconds: 20,
          MaxNumberOfMessages: 10,
          VisibilityTimeout: 30,
        }),
        { abortSignal: this.stopping.signal },
      );
      messages = received.Messages ?? [];
    } catch (error) {
      if (this.stopping.signal.aborted) return;
      this.logger.error(`Could not receive payment events: ${describe(error)}`);
      await this.sleep(SQS_FAILURE_BACKOFF_MS);
      return;
    }
    for (const message of messages) await this.process(message);
  }

  private async run(): Promise<void> {
    while (this.running) await this.pollOnce();
  }

  private async process(message: Message): Promise<void> {
    try {
      if (await this.isDone(message.Body ?? '')) await this.delete(message);
    } catch (error) {
      this.logger.error(
        `Payment event ${message.MessageId} failed and will be retried: ${describe(error)}`,
      );
    }
  }

  /** Whether the message can leave the queue. Logs IDs and statuses only. */
  private async isDone(body: string): Promise<boolean> {
    const result = await this.handlePaymentEvent.execute(body);
    if (!result.ok) {
      if (result.error.code === 'INVALID_PAYMENT_EVENT') {
        this.logger.warn(
          `Discarded an invalid payment event: ${result.error.reason}`,
        );
        return true;
      }
      this.logger.warn(`Payment event will be retried: ${result.error.code}`);
      return false;
    }
    const handled = result.value;
    switch (handled.outcome) {
      case 'FINALIZED':
        this.logger.log(
          `Transaction ${handled.transactionId} finalized as ${handled.status}`,
        );
        break;
      case 'UNKNOWN_REFERENCE':
        this.logger.warn(
          `Payment event for unknown reference ${handled.reference}`,
        );
        break;
      case 'NEEDS_MANUAL_REVIEW':
        this.logger.error(
          `Transaction ${handled.transactionId} expired but the gateway approved it: needs manual review`,
        );
        break;
    }
    return true;
  }

  private async delete(message: Message): Promise<void> {
    await this.sqs.send(
      new DeleteMessageCommand({
        QueueUrl: this.queueUrl,
        ReceiptHandle: message.ReceiptHandle,
      }),
    );
  }
}

const describe = (error: unknown): string =>
  error instanceof Error ? error.name : 'unknown error';
