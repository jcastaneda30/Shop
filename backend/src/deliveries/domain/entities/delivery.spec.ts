import { aPendingTransaction } from '../../../../test/support/transaction-fixtures';
import { Delivery } from './delivery';

const now = new Date('2026-12-10T10:00:00Z');

describe('Delivery', () => {
  it('is created PENDING for an APPROVED transaction', () => {
    const approved = aPendingTransaction().finalize('APPROVED', null, now);
    if (!approved.ok) throw new Error('setup');

    expect(Delivery.createFor(approved.value, 'd1', now)).toEqual({
      ok: true,
      value: {
        id: 'd1',
        transactionId: approved.value.id,
        status: 'PENDING',
        createdAt: now,
      },
    });
  });

  it('is refused for a transaction that is not APPROVED', () => {
    const transaction = aPendingTransaction();

    expect(Delivery.createFor(transaction, 'd1', now)).toEqual({
      ok: false,
      error: { code: 'DELIVERY_NOT_ALLOWED', transactionId: transaction.id },
    });
  });
});
