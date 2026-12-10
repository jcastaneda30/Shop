import { InMemoryTransactionRepository } from '../../../../test/support/in-memory-transaction-repository';
import { aPendingTransaction } from '../../../../test/support/transaction-fixtures';
import { FinalizeTransactionUseCase } from './finalize-transaction-use-case';

const now = new Date('2026-12-10T10:05:00Z');

describe('FinalizeTransactionUseCase', () => {
  let transactions: InMemoryTransactionRepository;
  let useCase: FinalizeTransactionUseCase;
  const pending = aPendingTransaction();

  beforeEach(() => {
    transactions = new InMemoryTransactionRepository();
    transactions.transactions.set(pending.id, pending);
    useCase = new FinalizeTransactionUseCase(
      transactions,
      { now: () => now },
      { uuid: () => 'd1', randomBase32: () => '' },
    );
  });

  it('APPROVED finalizes the transaction and creates one delivery', async () => {
    const result = await useCase.execute({
      transactionId: pending.id,
      status: 'APPROVED',
      statusMessage: null,
    });

    expect(result.ok && result.value).toMatchObject({
      status: 'APPROVED',
      deliveryId: 'd1',
      finalizedAt: now,
    });
    expect([...transactions.deliveries.values()]).toEqual([
      {
        id: 'd1',
        transactionId: pending.id,
        status: 'PENDING',
        createdAt: now,
      },
    ]);
  });

  it.each(['DECLINED', 'VOIDED', 'ERROR'] as const)(
    '%s finalizes without a delivery',
    async (status) => {
      const result = await useCase.execute({
        transactionId: pending.id,
        status,
        statusMessage: 'reason',
      });

      expect(result.ok && result.value).toMatchObject({
        status,
        statusMessage: 'reason',
        deliveryId: null,
      });
      expect(transactions.deliveries.size).toBe(0);
    },
  );

  it('finalizing twice returns TRANSACTION_ALREADY_FINALIZED and keeps one delivery', async () => {
    await useCase.execute({
      transactionId: pending.id,
      status: 'APPROVED',
      statusMessage: null,
    });

    const second = await useCase.execute({
      transactionId: pending.id,
      status: 'APPROVED',
      statusMessage: null,
    });

    expect(!second.ok && second.error.code).toBe(
      'TRANSACTION_ALREADY_FINALIZED',
    );
    expect(transactions.deliveries.size).toBe(1);
  });

  it('a concurrent finalize that loses the conditional update also returns TRANSACTION_ALREADY_FINALIZED', async () => {
    jest.spyOn(transactions, 'finalize').mockResolvedValueOnce({
      ok: false,
      error: {
        code: 'TRANSACTION_ALREADY_FINALIZED',
        transactionId: pending.id,
      },
    });

    const result = await useCase.execute({
      transactionId: pending.id,
      status: 'APPROVED',
      statusMessage: null,
    });

    expect(!result.ok && result.error.code).toBe(
      'TRANSACTION_ALREADY_FINALIZED',
    );
  });

  it('returns TRANSACTION_NOT_FOUND for an unknown ID', async () => {
    expect(
      await useCase.execute({
        transactionId: 'nope',
        status: 'APPROVED',
        statusMessage: null,
      }),
    ).toEqual({
      ok: false,
      error: { code: 'TRANSACTION_NOT_FOUND', transactionId: 'nope' },
    });
  });
});
