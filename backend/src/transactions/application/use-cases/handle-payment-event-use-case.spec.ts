import {
  FakePaymentGateway,
  UNAVAILABLE,
} from '../../../../test/support/fake-payment-gateway';
import { InMemoryTransactionRepository } from '../../../../test/support/in-memory-transaction-repository';
import { aPendingTransaction } from '../../../../test/support/transaction-fixtures';
import { err, ok } from '../../../shared/domain/result';
import type { Transaction } from '../../domain/entities/transaction';
import type {
  PaymentEvent,
  PaymentEventVerifier,
} from '../../domain/ports/payment-event-verifier';
import { FinalizeTransactionUseCase } from './finalize-transaction-use-case';
import { HandlePaymentEventUseCase } from './handle-payment-event-use-case';

const now = new Date('2026-12-10T10:05:00Z');
const REFERENCE = 'TX-20261210-AAAAAAAAAAAA';

/** Accepts any JSON PaymentEvent; the checksum itself is covered by the verifier's spec. */
const verifier: PaymentEventVerifier = {
  verify: (rawEvent) =>
    rawEvent === 'forged'
      ? err({ code: 'INVALID_PAYMENT_EVENT', reason: 'bad checksum' })
      : ok(JSON.parse(rawEvent) as PaymentEvent),
};

const anEvent = (changes: Partial<PaymentEvent> = {}) =>
  JSON.stringify({
    externalPaymentId: 'ext-1',
    reference: REFERENCE,
    status: 'APPROVED',
    ...changes,
  });

describe('HandlePaymentEventUseCase', () => {
  let transactions: InMemoryTransactionRepository;
  let gateway: FakePaymentGateway;
  let useCase: HandlePaymentEventUseCase;

  const store = (transaction: Transaction) => {
    transactions.transactions.set(transaction.id, transaction);
    return transaction;
  };
  const sentToGateway = () => {
    const accepted = aPendingTransaction().recordPaymentAccepted('ext-1');
    if (!accepted.ok) throw new Error('setup');
    return store(accepted.value);
  };
  const expired = (externalPaymentId: string | null) => {
    const base = externalPaymentId
      ? aPendingTransaction().recordPaymentAccepted(externalPaymentId)
      : ok(aPendingTransaction());
    if (!base.ok) throw new Error('setup');
    const failed = base.value.finalize('ERROR', 'Expired', now);
    if (!failed.ok) throw new Error('setup');
    return failed.value;
  };
  const stored = (id: string) => transactions.transactions.get(id);

  beforeEach(() => {
    transactions = new InMemoryTransactionRepository();
    gateway = new FakePaymentGateway();
    const finalize = new FinalizeTransactionUseCase(
      transactions,
      { now: () => now },
      { uuid: () => 'd1', randomBase32: () => '' },
    );
    useCase = new HandlePaymentEventUseCase(
      verifier,
      transactions,
      gateway,
      finalize,
    );
  });

  it('rejects an invalid event and changes nothing', async () => {
    const transaction = sentToGateway();

    expect(await useCase.execute('forged')).toMatchObject({
      ok: false,
      error: { code: 'INVALID_PAYMENT_EVENT' },
    });
    expect(gateway.statusRequests).toEqual([]);
    expect(stored(transaction.id)?.status).toBe('PENDING');
  });

  it('finalizes with the status the gateway reports and creates the delivery', async () => {
    const transaction = sentToGateway();
    gateway.scriptStatus('ext-1', 'APPROVED', null, REFERENCE);

    expect(await useCase.execute(anEvent())).toEqual(
      ok({
        outcome: 'FINALIZED',
        transactionId: transaction.id,
        status: 'APPROVED',
      }),
    );
    expect(gateway.statusRequests).toEqual(['ext-1']);
    expect(transactions.deliveries.size).toBe(1);
  });

  it('trusts the gateway over the event', async () => {
    const transaction = sentToGateway();
    gateway.scriptStatus('ext-1', 'DECLINED');

    await useCase.execute(anEvent({ status: 'APPROVED' }));

    expect(stored(transaction.id)?.status).toBe('DECLINED');
    expect(transactions.deliveries.size).toBe(0);
  });

  it('treats the same event delivered twice as success, without a second change', async () => {
    sentToGateway();
    gateway.scriptStatus('ext-1', 'APPROVED');

    await useCase.execute(anEvent());
    const second = await useCase.execute(anEvent());

    expect(second.ok && second.value.outcome).toBe('ALREADY_FINAL');
    expect(gateway.statusRequests).toEqual(['ext-1']);
    expect(transactions.deliveries.size).toBe(1);
  });

  it('acknowledges an event for an unknown reference, since a retry would never help', async () => {
    expect(await useCase.execute(anEvent())).toEqual(
      ok({ outcome: 'UNKNOWN_REFERENCE', reference: REFERENCE }),
    );
    expect(gateway.statusRequests).toEqual([]);
  });

  it('returns PAYMENT_GATEWAY_UNAVAILABLE so the message is retried', async () => {
    const transaction = sentToGateway();
    gateway.paymentStatuses.set('ext-1', err(UNAVAILABLE));

    expect(await useCase.execute(anEvent())).toEqual(err(UNAVAILABLE));
    expect(stored(transaction.id)?.status).toBe('PENDING');
  });

  it('keeps the transaction PENDING while the gateway still says PENDING', async () => {
    const transaction = sentToGateway();

    expect(await useCase.execute(anEvent())).toEqual(
      ok({ outcome: 'STILL_PENDING', transactionId: transaction.id }),
    );
  });

  it('stores the payment ID from the event when the create call timed out', async () => {
    const transaction = store(aPendingTransaction());
    gateway.scriptStatus('ext-9', 'APPROVED', null, REFERENCE);

    await useCase.execute(anEvent({ externalPaymentId: 'ext-9' }));

    expect(stored(transaction.id)?.toProps()).toMatchObject({
      externalPaymentId: 'ext-9',
      status: 'APPROVED',
    });
  });

  it('rejects an event whose payment belongs to another reference', async () => {
    const transaction = store(aPendingTransaction());
    gateway.scriptStatus('ext-9', 'APPROVED', null, 'TX-20261210-BBBBBBBBBBBB');

    expect(
      await useCase.execute(anEvent({ externalPaymentId: 'ext-9' })),
    ).toMatchObject({ ok: false, error: { code: 'INVALID_PAYMENT_EVENT' } });
    expect(stored(transaction.id)?.toProps()).toMatchObject({
      externalPaymentId: null,
      status: 'PENDING',
    });
  });

  it('does not query the gateway for a final transaction', async () => {
    store(expired('ext-1'));

    const result = await useCase.execute(anEvent({ status: 'DECLINED' }));

    expect(result.ok && result.value.outcome).toBe('ALREADY_FINAL');
    expect(gateway.statusRequests).toEqual([]);
  });

  it('flags an expired transaction that the gateway approved for manual review, and leaves it as is', async () => {
    const transaction = store(expired(null));
    gateway.scriptStatus('ext-1', 'APPROVED');

    expect(await useCase.execute(anEvent())).toEqual(
      ok({ outcome: 'NEEDS_MANUAL_REVIEW', transactionId: transaction.id }),
    );
    expect(stored(transaction.id)?.status).toBe('ERROR');
    expect(transactions.deliveries.size).toBe(0);
  });

  it('flags for manual review when the expiry job finalized it while the event was handled', async () => {
    const pending = aPendingTransaction().recordPaymentAccepted('ext-1');
    if (!pending.ok) throw new Error('setup');
    const transaction = store(expired('ext-1'));
    jest
      .spyOn(transactions, 'findByReference')
      .mockResolvedValue(pending.value);
    gateway.scriptStatus('ext-1', 'APPROVED');

    expect(await useCase.execute(anEvent())).toEqual(
      ok({ outcome: 'NEEDS_MANUAL_REVIEW', transactionId: transaction.id }),
    );
  });
});
