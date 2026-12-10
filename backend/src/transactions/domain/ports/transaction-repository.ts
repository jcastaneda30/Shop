import type { InsufficientStock } from '../../../products/domain/errors/product-errors';
import type { Result } from '../../../shared/domain/result';
import type { Transaction } from '../entities/transaction';
import type { DuplicateIdempotencyKey } from '../errors/transaction-errors';
import type { TransactionStatus } from '../value-objects/transaction-status';

export const TRANSACTION_REPOSITORY = Symbol('TransactionRepository');

export interface TransactionRepository {
  findById(id: string): Promise<Transaction | null>;
  findByIdempotencyKey(key: string): Promise<Transaction | null>;
  /** Atomically takes the units from the product's stock and inserts the PENDING transaction. */
  reserveStockAndCreate(
    transaction: Transaction,
  ): Promise<Result<Transaction, InsufficientStock | DuplicateIdempotencyKey>>;
  /** Writes the payment fields only if the stored status is still `expectedStatus`. Returns whether it was written. */
  save(
    transaction: Transaction,
    expectedStatus: TransactionStatus,
  ): Promise<boolean>;
}
