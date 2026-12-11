import { aCustomer } from '../../../../test/support/customer-fixtures';
import {
  FakePaymentGateway,
  UNAVAILABLE,
} from '../../../../test/support/fake-payment-gateway';
import { InMemoryCustomerRepository } from '../../../../test/support/in-memory-customer-repository';
import { InMemoryProductRepository } from '../../../../test/support/in-memory-product-repository';
import { InMemoryTransactionRepository } from '../../../../test/support/in-memory-transaction-repository';
import { aProduct } from '../../../../test/support/product-fixtures';
import { SHIPPING_ADDRESS } from '../../../../test/support/transaction-fixtures';
import { err } from '../../../shared/domain/result';
import {
  CreateAndPayTransactionUseCase,
  type CreateAndPayTransactionInput,
} from './create-and-pay-transaction-use-case';

const PRODUCT_ID = 'p1';
const CUSTOMER_ID = 'c1';
const now = new Date('2026-12-10T10:00:00Z');

const input: CreateAndPayTransactionInput = {
  idempotencyKey: 'key-1',
  productId: PRODUCT_ID,
  quantity: 2,
  customerId: CUSTOMER_ID,
  shippingAddress: SHIPPING_ADDRESS,
  payment: {
    cardToken: 'tok_test_1',
    installments: 1,
    acceptanceToken: 'acc-1',
    personalDataAuthToken: 'acc-2',
  },
};

describe('CreateAndPayTransactionUseCase', () => {
  let transactions: InMemoryTransactionRepository;
  let gateway: FakePaymentGateway;
  let useCase: CreateAndPayTransactionUseCase;
  let sequence: number;

  beforeEach(() => {
    sequence = 0;
    transactions = new InMemoryTransactionRepository({ [PRODUCT_ID]: 12 });
    gateway = new FakePaymentGateway();
    useCase = new CreateAndPayTransactionUseCase({
      transactions,
      products: new InMemoryProductRepository([
        aProduct({ id: PRODUCT_ID, priceInCents: 25000000, stock: 12 }),
      ]),
      customers: new InMemoryCustomerRepository([
        aCustomer({ id: CUSTOMER_ID, email: 'jane@example.com' }),
      ]),
      gateway,
      fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1000000 },
      clock: { now: () => now },
      ids: {
        uuid: () => `tx-${++sequence}`,
        randomBase32: (length) => 'B'.repeat(length),
      },
      transactionTtlMinutes: 15,
    });
  });

  it('creates the PENDING transaction, reserves the stock and sends the payment', async () => {
    const result = await useCase.execute(input);

    expect(result.ok && result.value.replayed).toBe(false);
    expect(result.ok && result.value.transaction).toMatchObject({
      id: 'tx-1',
      reference: 'TX-20261210-BBBBBBBBBBBB',
      status: 'PENDING',
      quantity: 2,
      totalInCents: 51300000,
      deliveryId: null,
    });
    expect(transactions.stock.get(PRODUCT_ID)).toBe(10);
    expect(gateway.createdPayments).toEqual([
      {
        reference: 'TX-20261210-BBBBBBBBBBBB',
        amountInCents: 51300000,
        currency: 'COP',
        customerEmail: 'jane@example.com',
        cardToken: 'tok_test_1',
        installments: 1,
        acceptanceToken: 'acc-1',
        personalDataAuthToken: 'acc-2',
      },
    ]);
    expect(transactions.transactions.get('tx-1')?.toProps()).toMatchObject({
      externalPaymentId: 'ext-TX-20261210-BBBBBBBBBBBB',
      paymentAttemptedAt: now,
      expiresAt: new Date('2026-12-10T10:15:00Z'),
    });
  });

  it('replays the same key and body: the stored transaction, without calling the gateway again', async () => {
    await useCase.execute(input);

    const replay = await useCase.execute({
      ...input,
      payment: { ...input.payment, cardToken: 'tok_test_2' },
    });

    expect(replay.ok && replay.value).toMatchObject({
      replayed: true,
      transaction: { id: 'tx-1' },
    });
    expect(gateway.createdPayments).toHaveLength(1);
    expect(transactions.stock.get(PRODUCT_ID)).toBe(10);
  });

  it('rejects the same key with a different body', async () => {
    await useCase.execute(input);

    expect(await useCase.execute({ ...input, quantity: 3 })).toEqual(
      err({ code: 'IDEMPOTENCY_KEY_REUSED', transactionId: 'tx-1' }),
    );
    expect(gateway.createdPayments).toHaveLength(1);
  });

  it.each([
    ['PRODUCT_NOT_FOUND', { productId: 'unknown' }],
    ['CUSTOMER_NOT_FOUND', { customerId: 'unknown' }],
    ['INVALID_QUANTITY', { quantity: 11 }],
    [
      'INVALID_SHIPPING_ADDRESS',
      { shippingAddress: { ...SHIPPING_ADDRESS, country: 'US' } },
    ],
  ])(
    'returns %s without creating anything or calling the gateway',
    async (code, change) => {
      const result = await useCase.execute({ ...input, ...change });

      expect(!result.ok && result.error.code).toBe(code);
      expect(transactions.transactions.size).toBe(0);
      expect(gateway.createdPayments).toHaveLength(0);
    },
  );

  it('returns INSUFFICIENT_STOCK without creating a transaction or calling the gateway', async () => {
    transactions.stock.set(PRODUCT_ID, 1);

    expect(await useCase.execute(input)).toEqual(
      err({ code: 'INSUFFICIENT_STOCK', availableStock: 1 }),
    );
    expect(transactions.transactions.size).toBe(0);
    expect(gateway.createdPayments).toHaveLength(0);
  });

  it('marks the transaction ERROR when the gateway rejects it, and leaves the stock to the release job', async () => {
    gateway.nextPayment = err({
      code: 'PAYMENT_REJECTED',
      reason: 'The token was already used',
    });

    const result = await useCase.execute(input);

    expect(result.ok && result.value.transaction).toMatchObject({
      status: 'ERROR',
      statusMessage: 'The token was already used',
      finalizedAt: now,
    });
    expect(
      transactions.transactions.get('tx-1')?.toProps().stockReleasedAt,
    ).toBeNull();
    expect(transactions.stock.get(PRODUCT_ID)).toBe(10);
  });

  it('leaves the transaction PENDING without a gateway ID when the gateway does not answer', async () => {
    gateway.nextPayment = err(UNAVAILABLE);

    const result = await useCase.execute(input);

    expect(result.ok && result.value.transaction.status).toBe('PENDING');
    expect(transactions.transactions.get('tx-1')?.toProps()).toMatchObject({
      externalPaymentId: null,
      paymentAttemptedAt: now,
    });
  });

  it('a concurrent duplicate that loses the insert returns the stored transaction as a replay', async () => {
    const first = await useCase.execute(input);
    // Simulates the race: the replay check found nothing, but the insert hits the unique key.
    jest
      .spyOn(transactions, 'findByIdempotencyKey')
      .mockResolvedValueOnce(null);

    const second = await useCase.execute(input);

    expect(second.ok && second.value.replayed).toBe(true);
    expect(second.ok && second.value.transaction.id).toBe(
      first.ok && first.value.transaction.id,
    );
    expect(gateway.createdPayments).toHaveLength(1);
  });
});
