import { err, ok } from '../../src/shared/domain/result';
import type { Transaction } from '../../src/transactions/domain/entities/transaction';
import type { TransactionRepository } from '../../src/transactions/domain/ports/transaction-repository';
import type { TransactionStatus } from '../../src/transactions/domain/value-objects/transaction-status';

/** Fake of TransactionRepository. It keeps its own stock per product to emulate the atomic reservation. */
export class InMemoryTransactionRepository implements TransactionRepository {
  readonly transactions = new Map<string, Transaction>();
  readonly stock: Map<string, number>;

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
}
