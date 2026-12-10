import type { InsufficientStock } from '../../../products/domain/errors/product-errors';
import type { Result } from '../../../shared/domain/result';
import type { Transaction } from '../entities/transaction';
import type { Delivery } from '../../../deliveries/domain/entities/delivery';
import type {
  DuplicateIdempotencyKey,
  TransactionAlreadyFinalized,
} from '../errors/transaction-errors';
import type {
  FinalStatus,
  TransactionStatus,
} from '../value-objects/transaction-status';

export type FinalizeTransaction = {
  transactionId: string;
  status: FinalStatus;
  statusMessage: string | null;
  finalizedAt: Date;
  /** Created in the same database transaction; only for APPROVED. */
  delivery: Delivery | null;
};

export type ExpiryCutoffs = {
  /** PENDING transactions that expired before this moment, never sent to the gateway. */
  now: Date;
  /** Those whose payment was attempted (the gateway may have it) only if they expired before this. */
  attemptedBefore: Date;
};

export const TRANSACTION_REPOSITORY = Symbol('TransactionRepository');

export interface TransactionRepository {
  findById(id: string): Promise<Transaction | null>;
  findByIdempotencyKey(key: string): Promise<Transaction | null>;
  findByReference(reference: string): Promise<Transaction | null>;
  /** Atomically takes the units from the product's stock and inserts the PENDING transaction. */
  reserveStockAndCreate(
    transaction: Transaction,
  ): Promise<Result<Transaction, InsufficientStock | DuplicateIdempotencyKey>>;
  /** Writes the payment fields only if the stored status is still `expectedStatus`. Returns whether it was written. */
  save(
    transaction: Transaction,
    expectedStatus: TransactionStatus,
  ): Promise<boolean>;
  /** Applies a final status only if the stored one is still PENDING, so concurrent syncs change it once. */
  finalize(
    input: FinalizeTransaction,
  ): Promise<Result<Transaction, TransactionAlreadyFinalized>>;
  /** PENDING transactions without a gateway payment ID that expired before the cutoffs, oldest first. */
  findExpiredPending(
    cutoffs: ExpiryCutoffs,
    limit: number,
  ): Promise<Transaction[]>;
  findFailedWithUnreleasedStock(limit: number): Promise<Transaction[]>;
  /** Returns the units to the product once: false if the stock was already released (another run won). */
  releaseStock(transaction: Transaction, releasedAt: Date): Promise<boolean>;
}
