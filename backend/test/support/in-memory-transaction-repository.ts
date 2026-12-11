import { err, ok } from '../../src/shared/domain/result';
import type { Transaction } from '../../src/transactions/domain/entities/transaction';
import type { Delivery } from '../../src/deliveries/domain/entities/delivery';
import { Transaction as TransactionEntity } from '../../src/transactions/domain/entities/transaction';
import type {
  ExpiryCutoffs,
  FinalizeTransaction,
  TransactionRepository,
} from '../../src/transactions/domain/ports/transaction-repository';
import {
  FAILED_STATUSES,
  type TransactionStatus,
} from '../../src/transactions/domain/value-objects/transaction-status';

/** Fake of TransactionRepository. It keeps its own stock per product to emulate the atomic reservation. */
export class InMemoryTransactionRepository implements TransactionRepository {
  readonly transactions = new Map<string, Transaction>();
  readonly stock: Map<string, number>;
  readonly deliveries = new Map<string, Delivery>();

  constructor(stockByProduct: Record<string, number> = {}) {
    this.stock = new Map(Object.entries(stockByProduct));
  }

  findById(id: string) {
    return Promise.resolve(this.transactions.get(id) ?? null);
  }

  findByIdempotencyKey(key: string) {
    const found = [...this.transactions.values()].find(
      (transaction) => transaction.toProps().idempotencyKey === key,
    );
    return Promise.resolve(found ?? null);
  }

  findByReference(reference: string) {
    const found = [...this.transactions.values()].find(
      (transaction) => transaction.reference === reference,
    );
    return Promise.resolve(found ?? null);
  }

  async reserveStockAndCreate(transaction: Transaction) {
    const { productId, quantity, idempotencyKey } = transaction.toProps();
    if (await this.findByIdempotencyKey(idempotencyKey)) {
      return err({ code: 'DUPLICATE_IDEMPOTENCY_KEY' as const });
    }
    const available = this.stock.get(productId) ?? 0;
    if (available < quantity) {
      return err({
        code: 'INSUFFICIENT_STOCK' as const,
        availableStock: available,
      });
    }
    this.stock.set(productId, available - quantity);
    this.transactions.set(transaction.id, transaction);
    return ok(transaction);
  }

  save(transaction: Transaction, expectedStatus: TransactionStatus) {
    const stored = this.transactions.get(transaction.id);
    if (stored?.status !== expectedStatus) return Promise.resolve(false);
    this.transactions.set(transaction.id, transaction);
    return Promise.resolve(true);
  }

  finalize(input: FinalizeTransaction) {
    const stored = this.transactions.get(input.transactionId);
    if (!stored || stored.status !== 'PENDING') {
      return Promise.resolve(
        err({
          code: 'TRANSACTION_ALREADY_FINALIZED' as const,
          transactionId: input.transactionId,
        }),
      );
    }
    if (input.delivery) this.deliveries.set(input.delivery.id, input.delivery);
    const finalized = TransactionEntity.restore({
      ...stored.toProps(),
      status: input.status,
      statusMessage: input.statusMessage,
      finalizedAt: input.finalizedAt,
      deliveryId: input.delivery?.id ?? null,
    });
    this.transactions.set(finalized.id, finalized);
    return Promise.resolve(ok(finalized));
  }

  findExpiredPending({ now, attemptedBefore }: ExpiryCutoffs, limit: number) {
    const expired = [...this.transactions.values()]
      .map((transaction) => transaction.toProps())
      .filter(
        (props) =>
          props.status === 'PENDING' &&
          props.externalPaymentId === null &&
          props.expiresAt < now &&
          (props.paymentAttemptedAt === null ||
            props.expiresAt < attemptedBefore),
      )
      .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())
      .slice(0, limit)
      .map((props) => this.transactions.get(props.id) as Transaction);
    return Promise.resolve(expired);
  }

  findFailedWithUnreleasedStock(limit: number) {
    const failed = [...this.transactions.values()]
      .filter(
        (transaction) =>
          (FAILED_STATUSES as readonly string[]).includes(transaction.status) &&
          transaction.toProps().stockReleasedAt === null,
      )
      .slice(0, limit);
    return Promise.resolve(failed);
  }

  releaseStock(transaction: Transaction, releasedAt: Date) {
    const stored = this.transactions.get(transaction.id)?.toProps();
    if (!stored || stored.stockReleasedAt !== null)
      return Promise.resolve(false);
    this.transactions.set(
      stored.id,
      TransactionEntity.restore({ ...stored, stockReleasedAt: releasedAt }),
    );
    this.stock.set(
      stored.productId,
      (this.stock.get(stored.productId) ?? 0) + stored.quantity,
    );
    return Promise.resolve(true);
  }
}
