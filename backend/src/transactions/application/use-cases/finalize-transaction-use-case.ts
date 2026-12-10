import { Delivery } from '../../../deliveries/domain/entities/delivery';
import type { Clock } from '../../../shared/domain/ports/clock';
import type { IdGenerator } from '../../../shared/domain/ports/id-generator';
import {
  andThenAsync,
  err,
  map,
  type Result,
} from '../../../shared/domain/result';
import type { Transaction } from '../../domain/entities/transaction';
import type {
  TransactionAlreadyFinalized,
  TransactionNotFound,
} from '../../domain/errors/transaction-errors';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import type { FinalStatus } from '../../domain/value-objects/transaction-status';
import { toTransactionView, type TransactionView } from '../transaction-view';

export type FinalizeTransactionInput = {
  transactionId: string;
  status: FinalStatus;
  statusMessage: string | null;
};

export type FinalizeTransactionError =
  TransactionNotFound | TransactionAlreadyFinalized;

/**
 * UC-09 Finalize transaction: applies a final status exactly once. APPROVED
 * also creates the delivery; any other status only records itself, and the
 * stock release job (UC-12) returns the units. Callers (UC-08, UC-11, UC-12)
 * treat TRANSACTION_ALREADY_FINALIZED as success.
 */
export class FinalizeTransactionUseCase {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(
    input: FinalizeTransactionInput,
  ): Promise<Result<TransactionView, FinalizeTransactionError>> {
    const stored = await this.transactions.findById(input.transactionId);
    if (!stored)
      return err({
        code: 'TRANSACTION_NOT_FOUND',
        transactionId: input.transactionId,
      });
    const now = this.clock.now();
    return andThenAsync(
      stored.finalize(input.status, input.statusMessage, now),
      async (finalized) =>
        map(
          await this.transactions.finalize({
            transactionId: finalized.id,
            status: input.status,
            statusMessage: input.statusMessage,
            finalizedAt: now,
            delivery: this.deliveryFor(finalized, now),
          }),
          toTransactionView,
        ),
    );
  }

  private deliveryFor(transaction: Transaction, now: Date): Delivery | null {
    const delivery = Delivery.createFor(transaction, this.ids.uuid(), now);
    return delivery.ok ? delivery.value : null;
  }
}
