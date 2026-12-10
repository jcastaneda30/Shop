import { aPendingTransaction } from '../../../../test/support/transaction-fixtures';
import { Transaction } from './transaction';

const now = new Date('2026-12-10T10:00:00Z');

describe('Transaction', () => {
  it('creates a PENDING transaction', () => {
    const transaction = aPendingTransaction();

    expect(transaction.status).toBe('PENDING');
    expect(transaction.isFinal()).toBe(false);
  });

  it.each([
    ['amounts that do not add up', { totalInCents: 1 }],
    [
      'a product amount that is not price × quantity',
      { productAmountInCents: 1 },
    ],
    ['an invalid quantity', { quantity: 0 }],
  ])('rejects %s', (_case, change) => {
    const props = aPendingTransaction().toProps();

    expect(Transaction.createPending({ ...props, ...change })).toEqual({
      ok: false,
      error: {
        code: 'INVALID_TRANSACTION',
        reason: expect.any(String) as string,
      },
    });
  });

  it('records the payment attempt and the gateway ID while PENDING', () => {
    const attempted = aPendingTransaction().markPaymentAttempted(now);
    const accepted = attempted.ok
      ? attempted.value.recordPaymentAccepted('ext-1')
      : attempted;

    expect(accepted.ok && accepted.value.toProps()).toMatchObject({
      status: 'PENDING',
      paymentAttemptedAt: now,
      externalPaymentId: 'ext-1',
    });
  });

  it('cannot record a second gateway ID', () => {
    const accepted = aPendingTransaction().recordPaymentAccepted('ext-1');
    const again = accepted.ok
      ? accepted.value.recordPaymentAccepted('ext-2')
      : accepted;

    expect(again.ok).toBe(false);
  });

  it('a rejected payment becomes ERROR, final, with the reason', () => {
    const rejected = aPendingTransaction().recordPaymentRejected(
      'Invalid token',
      now,
    );

    expect(rejected.ok && rejected.value.toProps()).toMatchObject({
      status: 'ERROR',
      statusMessage: 'Invalid token',
      finalizedAt: now,
    });
    expect(rejected.ok && rejected.value.isFinal()).toBe(true);
  });

  it('a final transaction never changes again', () => {
    const rejected = aPendingTransaction().recordPaymentRejected(
      'Invalid token',
      now,
    );
    if (!rejected.ok) throw new Error('setup');

    for (const change of [
      rejected.value.markPaymentAttempted(now),
      rejected.value.recordPaymentAccepted('ext-1'),
      rejected.value.recordPaymentRejected('again', now),
    ]) {
      expect(change).toEqual({
        ok: false,
        error: {
          code: 'TRANSACTION_ALREADY_FINALIZED',
          transactionId: rejected.value.id,
        },
      });
    }
  });

  describe('finalize', () => {
    it.each(['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] as const)(
      'moves PENDING to %s',
      (status) => {
        const result = aPendingTransaction().finalize(status, 'reason', now);

        expect(result.ok && result.value.toProps()).toMatchObject({
          status,
          statusMessage: 'reason',
          finalizedAt: now,
        });
      },
    );

    it('PENDING to PENDING is not a change', () => {
      const pending = aPendingTransaction();

      expect(pending.finalize('PENDING', null, now)).toEqual({
        ok: true,
        value: pending,
      });
    });

    it('a final transaction returns TRANSACTION_ALREADY_FINALIZED', () => {
      const approved = aPendingTransaction().finalize('APPROVED', null, now);

      expect(
        approved.ok && approved.value.finalize('DECLINED', null, now),
      ).toEqual({
        ok: false,
        error: {
          code: 'TRANSACTION_ALREADY_FINALIZED',
          transactionId: approved.ok ? approved.value.id : '',
        },
      });
    });
  });
});
