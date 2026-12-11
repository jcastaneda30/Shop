import { InMemoryTransactionRepository } from '../../../../test/support/in-memory-transaction-repository';
import { aPendingTransaction } from '../../../../test/support/transaction-fixtures';
import { Transaction } from '../../domain/entities/transaction';
import type { TransactionProps } from '../../domain/entities/transaction';
import { FinalizeTransactionUseCase } from './finalize-transaction-use-case';
import { ReleaseStockUseCase } from './release-stock-use-case';

const TTL_MINUTES = 15;
const PRODUCT_ID = aPendingTransaction().toProps().productId;
const expiresAt = aPendingTransaction().toProps().expiresAt; // 10:15
const minutesAfterExpiry = (minutes: number) =>
  new Date(expiresAt.getTime() + minutes * 60_000);

describe('ReleaseStockUseCase', () => {
  let transactions: InMemoryTransactionRepository;
  let useCase: ReleaseStockUseCase;

  const store = (changes: Partial<TransactionProps> = {}) => {
    const transaction = Transaction.restore({
      ...aPendingTransaction().toProps(),
      id: `t-${transactions.transactions.size + 1}`,
      ...changes,
    });
    transactions.transactions.set(transaction.id, transaction);
    return transaction;
  };
  const stored = (id: string) => transactions.transactions.get(id)?.toProps();
  const stock = () => transactions.stock.get(PRODUCT_ID);

  beforeEach(() => {
    transactions = new InMemoryTransactionRepository({ [PRODUCT_ID]: 5 });
    const finalize = new FinalizeTransactionUseCase(
      transactions,
      { now: () => minutesAfterExpiry(1) },
      { uuid: () => 'd1', randomBase32: () => '' },
    );
    useCase = new ReleaseStockUseCase(transactions, finalize, TTL_MINUTES);
  });

  it('expires a PENDING transaction never sent to the gateway and releases its stock in the same run', async () => {
    const transaction = store();

    const result = await useCase.execute(minutesAfterExpiry(1));

    expect(result).toEqual({
      ok: true,
      value: { expired: 1, released: 1, unconfirmed: [] },
    });
    expect(stored(transaction.id)).toMatchObject({
      status: 'ERROR',
      statusMessage: 'EXPIRED',
    });
    expect(stock()).toBe(7);
  });

  it('leaves a transaction that is not expired yet', async () => {
    const transaction = store();

    await useCase.execute(minutesAfterExpiry(-1));

    expect(stored(transaction.id)?.status).toBe('PENDING');
    expect(stock()).toBe(5);
  });

  it('gives an attempted payment one more TTL before expiring it', async () => {
    const transaction = store({ paymentAttemptedAt: expiresAt });

    await useCase.execute(minutesAfterExpiry(TTL_MINUTES - 1));

    expect(stored(transaction.id)?.status).toBe('PENDING');
  });

  it('then expires it as unconfirmed and reports it', async () => {
    const transaction = store({ paymentAttemptedAt: expiresAt });

    const result = await useCase.execute(minutesAfterExpiry(TTL_MINUTES + 1));

    expect(result.ok && result.value.unconfirmed).toEqual([transaction.id]);
    expect(stored(transaction.id)).toMatchObject({
      status: 'ERROR',
      statusMessage: 'EXPIRED_UNCONFIRMED',
    });
  });

  it('releases the stock of a failed transaction exactly once', async () => {
    const transaction = store({ status: 'DECLINED' });
    const now = minutesAfterExpiry(1);

    const first = await useCase.execute(now);
    const second = await useCase.execute(now);

    expect(first.ok && first.value.released).toBe(1);
    expect(second.ok && second.value.released).toBe(0);
    expect(stored(transaction.id)?.stockReleasedAt).toEqual(now);
    expect(stock()).toBe(7);
  });

  it('never releases the stock of an APPROVED transaction', async () => {
    store({ status: 'APPROVED' });

    await useCase.execute(minutesAfterExpiry(1));

    expect(stock()).toBe(5);
  });

  it('does not count a release that another run won', async () => {
    store({ status: 'VOIDED' });
    jest.spyOn(transactions, 'releaseStock').mockResolvedValue(false);

    const result = await useCase.execute(minutesAfterExpiry(1));

    expect(result.ok && result.value.released).toBe(0);
  });
});
