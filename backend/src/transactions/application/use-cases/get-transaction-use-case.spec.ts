import {
  FakePaymentGateway,
  UNAVAILABLE,
} from '../../../../test/support/fake-payment-gateway';
import { InMemoryTransactionRepository } from '../../../../test/support/in-memory-transaction-repository';
import { aPendingTransaction } from '../../../../test/support/transaction-fixtures';
import { err } from '../../../shared/domain/result';
import type { Transaction } from '../../domain/entities/transaction';
import { FinalizeTransactionUseCase } from './finalize-transaction-use-case';
import { GetTransactionUseCase } from './get-transaction-use-case';

const now = new Date('2026-12-10T10:05:00Z');

describe('GetTransactionUseCase', () => {
  let transactions: InMemoryTransactionRepository;
  let gateway: FakePaymentGateway;
  let useCase: GetTransactionUseCase;

  const store = (transaction: Transaction) => {
    transactions.transactions.set(transaction.id, transaction);
    return transaction;
  };
  const sentToGateway = () => {
    const accepted = aPendingTransaction().recordPaymentAccepted('ext-1');
    if (!accepted.ok) throw new Error('setup');
    return store(accepted.value);
  };

  beforeEach(() => {
    transactions = new InMemoryTransactionRepository();
    gateway = new FakePaymentGateway();
    const clock = { now: () => now };
    const finalize = new FinalizeTransactionUseCase(transactions, clock, {
      uuid: () => 'd1',
      randomBase32: () => '',
    });
    useCase = new GetTransactionUseCase(transactions, gateway, finalize);
  });

  it('returns a final transaction from the database without calling the gateway', async () => {
    const rejected = aPendingTransaction().recordPaymentRejected(
      'Invalid token',
      now,
    );
    if (!rejected.ok) throw new Error('setup');
    store(rejected.value);

    const result = await useCase.execute({ transactionId: rejected.value.id });

    expect(result.ok && result.value.status).toBe('ERROR');
    expect(gateway.statusRequests).toEqual([]);
  });

  it('syncs a PENDING transaction: APPROVED finalizes it with a delivery', async () => {
    const transaction = sentToGateway();
    gateway.scriptStatus('ext-1', 'APPROVED');

    const result = await useCase.execute({ transactionId: transaction.id });

    expect(result.ok && result.value).toMatchObject({
      status: 'APPROVED',
      deliveryId: 'd1',
    });
    expect(gateway.statusRequests).toEqual(['ext-1']);
  });

  it('returns the transaction as is while the gateway still says PENDING', async () => {
    const transaction = sentToGateway();

    const result = await useCase.execute({ transactionId: transaction.id });

    expect(result.ok && result.value.status).toBe('PENDING');
  });

  it('returns the stored transaction when the gateway does not answer', async () => {
    const transaction = sentToGateway();
    gateway.paymentStatuses.set('ext-1', err(UNAVAILABLE));

    const result = await useCase.execute({ transactionId: transaction.id });

    expect(result.ok && result.value.status).toBe('PENDING');
  });

  it('does not call the gateway for a PENDING transaction it never received', async () => {
    const transaction = store(aPendingTransaction());

    const result = await useCase.execute({ transactionId: transaction.id });

    expect(result.ok && result.value.status).toBe('PENDING');
    expect(gateway.statusRequests).toEqual([]);
  });

  it('when another sync finalized it first, returns the stored final transaction', async () => {
    const transaction = sentToGateway();
    gateway.scriptStatus('ext-1', 'APPROVED');
    const approved = transaction.finalize('APPROVED', null, now);
    if (!approved.ok) throw new Error('setup');
    // The read sees PENDING, but by the time it finalizes, the webhook already did.
    jest
      .spyOn(transactions, 'findById')
      .mockResolvedValueOnce(transaction)
      .mockResolvedValueOnce(transaction)
      .mockResolvedValueOnce(approved.value);
    jest.spyOn(transactions, 'finalize').mockResolvedValueOnce(
      err({
        code: 'TRANSACTION_ALREADY_FINALIZED',
        transactionId: transaction.id,
      }),
    );

    const result = await useCase.execute({ transactionId: transaction.id });

    expect(result.ok && result.value.status).toBe('APPROVED');
  });

  it('returns TRANSACTION_NOT_FOUND for an unknown ID', async () => {
    expect(await useCase.execute({ transactionId: 'nope' })).toEqual(
      err({ code: 'TRANSACTION_NOT_FOUND', transactionId: 'nope' }),
    );
  });
});
