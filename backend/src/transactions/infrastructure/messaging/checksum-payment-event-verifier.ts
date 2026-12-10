import { createHash, timingSafeEqual } from 'node:crypto';
import { err, ok, type Result } from '../../../shared/domain/result';
import type { InvalidPaymentEvent } from '../../domain/errors/transaction-errors';
import type {
  PaymentEvent,
  PaymentEventVerifier,
} from '../../domain/ports/payment-event-verifier';
import type { TransactionStatus } from '../../domain/value-objects/transaction-status';

const STATUSES: readonly string[] = [
  'PENDING',
  'APPROVED',
  'DECLINED',
  'VOIDED',
  'ERROR',
];

type JsonObject = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null;

/** Follows a dotted path such as `transaction.id` inside the event's `data`. */
const valueAt = (data: JsonObject, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (current, key) => (isRecord(current) ? current[key] : undefined),
      data,
    );

/**
 * Checks a `transaction.updated` event of the payment gateway. Its checksum is
 * the SHA-256 of the values at `signature.properties` (paths inside `data`),
 * concatenated in order, then the `timestamp`, then the events secret.
 */
export class ChecksumPaymentEventVerifier implements PaymentEventVerifier {
  constructor(private readonly eventsSecret: string) {}

  verify(rawEvent: string): Result<PaymentEvent, InvalidPaymentEvent> {
    const invalid = (reason: string) =>
      err<InvalidPaymentEvent>({ code: 'INVALID_PAYMENT_EVENT', reason });

    let body: unknown;
    try {
      body = JSON.parse(rawEvent);
    } catch {
      return invalid('The event is not valid JSON.');
    }
    if (!isRecord(body) || body.event !== 'transaction.updated')
      return invalid('The event type is not transaction.updated.');
    const { data, signature, timestamp } = body;
    if (!isRecord(data) || !isRecord(data.transaction))
      return invalid('The event has no transaction.');
    const { id, reference, status } = data.transaction;
    if (
      typeof id !== 'string' ||
      typeof reference !== 'string' ||
      typeof status !== 'string' ||
      !STATUSES.includes(status)
    )
      return invalid('The transaction fields are missing or unknown.');
    if (
      !isRecord(signature) ||
      typeof signature.checksum !== 'string' ||
      !Array.isArray(signature.properties) ||
      !signature.properties.every((path) => typeof path === 'string') ||
      (typeof timestamp !== 'number' && typeof timestamp !== 'string')
    )
      return invalid('The signature is missing.');

    const signed = signature.properties
      .map((path) => String(valueAt(data, path)))
      .join('');
    const expected = createHash('sha256')
      .update(`${signed}${timestamp}${this.eventsSecret}`)
      .digest();
    const received = Buffer.from(signature.checksum.toLowerCase(), 'hex');
    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    )
      return invalid('The checksum does not match.');

    return ok({
      externalPaymentId: id,
      reference,
      status: status as TransactionStatus,
    });
  }
}
