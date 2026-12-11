import type { PaymentGatewayUnavailable } from '../../../checkout/domain/errors/payment-gateway-errors';
import type {
  PaymentGateway,
  PaymentStatus,
} from '../../../checkout/domain/ports/payment-gateway';
import {
  andThenAsync,
  err,
  ok,
  type Result,
} from '../../../shared/domain/result';
import type { Transaction } from '../../domain/entities/transaction';
import type { InvalidPaymentEvent } from '../../domain/errors/transaction-errors';
import type {
  PaymentEvent,
  PaymentEventVerifier,
} from '../../domain/ports/payment-event-verifier';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import {
  isFinalStatus,
  type FinalStatus,
  type TransactionStatus,
} from '../../domain/value-objects/transaction-status';
import type { FinalizeTransactionUseCase } from './finalize-transaction-use-case';

/** What happened to the event; the consumer logs the unusual ones. */
export type HandlePaymentEventOutput =
  | { outcome: 'FINALIZED'; transactionId: string; status: FinalStatus }
  | { outcome: 'ALREADY_FINAL'; transactionId: string }
  | { outcome: 'STILL_PENDING'; transactionId: string }
  | { outcome: 'UNKNOWN_REFERENCE'; reference: string }
  /** Expired (ERROR) here but APPROVED at the gateway: the customer may have been charged. */
  | { outcome: 'NEEDS_MANUAL_REVIEW'; transactionId: string };

/** INVALID_PAYMENT_EVENT is never worth a retry; PAYMENT_GATEWAY_UNAVAILABLE is. */
export type HandlePaymentEventError =
  InvalidPaymentEvent | PaymentGatewayUnavailable;

type Handled = Result<HandlePaymentEventOutput, HandlePaymentEventError>;

/**
 * UC-11 Handle payment event. A verified event only triggers a sync: the
 * transaction is found by its reference, the gateway is asked for the real
 * status, and a final one is applied through UC-09.
 */
export class HandlePaymentEventUseCase {
  constructor(
    private readonly verifier: PaymentEventVerifier,
    private readonly transactions: TransactionRepository,
    private readonly gateway: PaymentGateway,
    private readonly finalizeTransaction: FinalizeTransactionUseCase,
  ) {}

  async execute(rawEvent: string): Promise<Handled> {
    return andThenAsync(this.verifier.verify(rawEvent), (event) =>
      this.handle(event),
    );
  }

  private async handle(event: PaymentEvent): Promise<Handled> {
    const transaction = await this.transactions.findByReference(
      event.reference,
    );
    if (!transaction)
      return ok({ outcome: 'UNKNOWN_REFERENCE', reference: event.reference });
    if (transaction.isFinal()) return this.reviewFinal(transaction, event);

    return andThenAsync(
      await this.askGateway(transaction, event),
      async (payment) => {
        await this.storePaymentId(transaction, event.externalPaymentId);
        if (!isFinalStatus(payment.status))
          return ok({
            outcome: 'STILL_PENDING' as const,
            transactionId: transaction.id,
          });
        return this.finalize(
          transaction,
          payment.status,
          payment.statusMessage,
        );
      },
    );
  }

  /** A final transaction never changes. Only an expired one that the event says was approved is worth asking about. */
  private async reviewFinal(
    transaction: Transaction,
    event: PaymentEvent,
  ): Promise<Handled> {
    if (transaction.status !== 'ERROR' || event.status !== 'APPROVED')
      return ok({ outcome: 'ALREADY_FINAL', transactionId: transaction.id });
    return andThenAsync(await this.askGateway(transaction, event), (payment) =>
      Promise.resolve(ok(this.finalOutcome(transaction, payment.status))),
    );
  }

  private async finalize(
    transaction: Transaction,
    status: FinalStatus,
    statusMessage: string | null,
  ): Promise<Handled> {
    const finalized = await this.finalizeTransaction.execute({
      transactionId: transaction.id,
      status,
      statusMessage,
    });
    if (finalized.ok)
      return ok({
        outcome: 'FINALIZED',
        transactionId: transaction.id,
        status,
      });
    // Another sync or the expiry job (UC-12) finalized it first.
    const current = await this.transactions.findById(transaction.id);
    return ok(this.finalOutcome(current ?? transaction, status));
  }

  /** Asks the gateway with our stored payment ID, or the event's when the create call timed out (UC-07). */
  private async askGateway(
    transaction: Transaction,
    event: PaymentEvent,
  ): Promise<Result<PaymentStatus, HandlePaymentEventError>> {
    const payment = await this.gateway.getPaymentStatus(
      transaction.externalPaymentId ?? event.externalPaymentId,
    );
    if (!payment.ok) return payment;
    const { reference } = payment.value;
    if (reference !== null && reference !== transaction.reference)
      return err({
        code: 'INVALID_PAYMENT_EVENT',
        reason: 'The payment belongs to another reference.',
      });
    return payment;
  }

  private async storePaymentId(
    transaction: Transaction,
    externalPaymentId: string,
  ): Promise<void> {
    if (transaction.externalPaymentId !== null) return;
    const accepted = transaction.recordPaymentAccepted(externalPaymentId);
    // Saved only while still PENDING; a lost race leaves the row to whoever finalized it.
    if (accepted.ok) await this.transactions.save(accepted.value, 'PENDING');
  }

  private finalOutcome(
    stored: Transaction,
    gatewayStatus: TransactionStatus,
  ): HandlePaymentEventOutput {
    return stored.status === 'ERROR' && gatewayStatus === 'APPROVED'
      ? { outcome: 'NEEDS_MANUAL_REVIEW', transactionId: stored.id }
      : { outcome: 'ALREADY_FINAL', transactionId: stored.id };
  }
}
