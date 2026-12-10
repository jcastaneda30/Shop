import type { PaymentGateway } from '../../../checkout/domain/ports/payment-gateway';
import { err, ok, type Result } from '../../../shared/domain/result';
import type { Transaction } from '../../domain/entities/transaction';
import type { TransactionNotFound } from '../../domain/errors/transaction-errors';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import { isFinalStatus } from '../../domain/value-objects/transaction-status';
import { toTransactionView, type TransactionView } from '../transaction-view';
import type { FinalizeTransactionUseCase } from './finalize-transaction-use-case';

export type GetTransactionInput = { transactionId: string };
export type GetTransactionError = TransactionNotFound;

/**
 * UC-08 Get transaction (sync-on-read). A PENDING transaction that the gateway
 * received is first synced with the gateway's status; a final one is returned
 * from the database and never sent to the gateway again. A gateway that does
 * not answer never fails the read: the stored transaction is returned.
 */
export class GetTransactionUseCase {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly gateway: PaymentGateway,
    private readonly finalizeTransaction: FinalizeTransactionUseCase,
  ) {}

  async execute(
    input: GetTransactionInput,
  ): Promise<Result<TransactionView, GetTransactionError>> {
    const stored = await this.transactions.findById(input.transactionId);
    if (!stored)
      return err({
        code: 'TRANSACTION_NOT_FOUND',
        transactionId: input.transactionId,
      });
    return ok(await this.sync(stored));
  }

  private async sync(transaction: Transaction): Promise<TransactionView> {
    const externalPaymentId = transaction.externalPaymentId;
    if (transaction.isFinal() || externalPaymentId === null)
      return toTransactionView(transaction);
    const payment = await this.gateway.getPaymentStatus(externalPaymentId);
    if (!payment.ok || !isFinalStatus(payment.value.status))
      return toTransactionView(transaction);
    const finalized = await this.finalizeTransaction.execute({
      transactionId: transaction.id,
      status: payment.value.status,
      statusMessage: payment.value.statusMessage,
    });
    if (finalized.ok) return finalized.value;
    // Another sync (webhook or a parallel poll) finalized it first: answer with what is stored now.
    const current = await this.transactions.findById(transaction.id);
    return toTransactionView(current ?? transaction);
  }
}
