import type { TransactionRecordWithDelivery } from '../../src/transactions/infrastructure/persistence/transaction-mapper';
import { TransactionMapper } from '../../src/transactions/infrastructure/persistence/transaction-mapper';
import { aPendingTransaction } from './transaction-fixtures';

/** A Prisma transaction record, as the database returns it. */
export const transactionRecord = (
  overrides: Partial<TransactionRecordWithDelivery> = {},
): TransactionRecordWithDelivery => ({
  ...(TransactionMapper.toCreateData(aPendingTransaction()) as Omit<
    TransactionRecordWithDelivery,
    'updatedAt' | 'delivery'
  >),
  updatedAt: new Date('2026-12-10T10:00:00Z'),
  delivery: null,
  ...overrides,
});
