import { ok, type Result } from '../../../shared/domain/result';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import type { FinalizeTransactionUseCase } from './finalize-transaction-use-case';

const BATCH_SIZE = 100;

export type ReleaseStockOutput = {
  /** PENDING transactions finalized as ERROR in this run. */
  expired: number;
  /** Failed transactions whose units went back to the product in this run. */
  released: number;
  /** Expired after a payment attempt the gateway never confirmed: it may still hold that payment. */
  unconfirmed: string[];
};

/**
 * UC-12 Release stock. First it expires stale PENDING transactions through
 * UC-09, then it returns the units of every failed transaction to its
 * product. The repository releases each one at most once, so concurrent runs
 * (several instances) never return the stock twice.
 */
export class ReleaseStockUseCase {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly finalizeTransaction: FinalizeTransactionUseCase,
    private readonly transactionTtlMinutes: number,
  ) {}

  async execute(now: Date): Promise<Result<ReleaseStockOutput, never>> {
    const { expired, unconfirmed } = await this.expire(now);
    const released = await this.release(now);
    return ok({ expired, released, unconfirmed });
  }

  private async expire(now: Date) {
    // The create call may have timed out after the gateway took the payment: wait one more TTL for its answer.
    const attemptedBefore = new Date(
      now.getTime() - this.transactionTtlMinutes * 60_000,
    );
    const stale = await this.transactions.findExpiredPending(
      { now, attemptedBefore },
      BATCH_SIZE,
    );
    let expired = 0;
    const unconfirmed: string[] = [];
    for (const transaction of stale) {
      const attempted = transaction.toProps().paymentAttemptedAt !== null;
      const finalized = await this.finalizeTransaction.execute({
        transactionId: transaction.id,
        status: 'ERROR',
        statusMessage: attempted ? 'EXPIRED_UNCONFIRMED' : 'EXPIRED',
      });
      // TRANSACTION_ALREADY_FINALIZED: a sync or an event got there first.
      if (!finalized.ok) continue;
      expired++;
      if (attempted) unconfirmed.push(transaction.id);
    }
    return { expired, unconfirmed };
  }

  private async release(now: Date): Promise<number> {
    const failed =
      await this.transactions.findFailedWithUnreleasedStock(BATCH_SIZE);
    let released = 0;
    for (const transaction of failed) {
      if (await this.transactions.releaseStock(transaction, now)) released++;
    }
    return released;
  }
}
