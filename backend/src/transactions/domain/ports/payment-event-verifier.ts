import type { Result } from '../../../shared/domain/result';
import type { InvalidPaymentEvent } from '../errors/transaction-errors';
import type { TransactionStatus } from '../value-objects/transaction-status';

export const PAYMENT_EVENT_VERIFIER = Symbol('PaymentEventVerifier');

/** What a verified event claims. It only triggers a sync: the gateway's answer is the truth. */
export type PaymentEvent = {
  externalPaymentId: string;
  reference: string;
  status: TransactionStatus;
};

export interface PaymentEventVerifier {
  /** Checks the raw message body (JSON) and its checksum. */
  verify(rawEvent: string): Result<PaymentEvent, InvalidPaymentEvent>;
}
