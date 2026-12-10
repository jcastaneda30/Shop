import { InMemoryDeliveryRepository } from '../../../../test/support/in-memory-delivery-repository';
import { InMemoryTransactionRepository } from '../../../../test/support/in-memory-transaction-repository';
import {
  SHIPPING_ADDRESS,
  aPendingTransaction,
} from '../../../../test/support/transaction-fixtures';
import type { DeliveryView } from '../../domain/value-objects/delivery-view';
import { GetDeliveryUseCase } from './get-delivery-use-case';

const now = new Date('2026-12-10T10:05:00Z');

describe('GetDeliveryUseCase', () => {
  const approved = aPendingTransaction({ id: 'tx-approved' }).finalize(
    'APPROVED',
    null,
    now,
  );
  const declined = aPendingTransaction({ id: 'tx-declined' }).finalize(
    'DECLINED',
    null,
    now,
  );
  if (!approved.ok || !declined.ok) throw new Error('setup');
  const delivery: DeliveryView = {
    id: 'd1',
    transactionId: 'tx-approved',
    status: 'PENDING',
    shippingAddress: SHIPPING_ADDRESS,
    createdAt: now,
    shippedAt: null,
    deliveredAt: null,
  };
  const transactions = new InMemoryTransactionRepository();
  transactions.transactions.set('tx-approved', approved.value);
  transactions.transactions.set('tx-declined', declined.value);
  const useCase = new GetDeliveryUseCase(
    new InMemoryDeliveryRepository([delivery]),
    transactions,
  );

  it('finds a delivery by its ID and through its transaction', async () => {
    expect(await useCase.execute({ by: 'id', deliveryId: 'd1' })).toEqual({
      ok: true,
      value: delivery,
    });
    expect(
      await useCase.execute({
        by: 'transaction',
        transactionId: 'tx-approved',
      }),
    ).toEqual({ ok: true, value: delivery });
  });

  it.each([
    ['an unknown delivery', { by: 'id' as const, deliveryId: 'nope' }],
    [
      'a transaction that is not approved',
      { by: 'transaction' as const, transactionId: 'tx-declined' },
    ],
  ])('returns DELIVERY_NOT_FOUND for %s', async (_case, input) => {
    expect(await useCase.execute(input)).toEqual({
      ok: false,
      error: { code: 'DELIVERY_NOT_FOUND' },
    });
  });

  it('returns TRANSACTION_NOT_FOUND for an unknown transaction', async () => {
    expect(
      await useCase.execute({ by: 'transaction', transactionId: 'nope' }),
    ).toEqual({
      ok: false,
      error: { code: 'TRANSACTION_NOT_FOUND', transactionId: 'nope' },
    });
  });
});
