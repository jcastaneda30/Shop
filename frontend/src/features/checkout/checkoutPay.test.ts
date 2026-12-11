import {
  approvedTransactionFixture,
  checkoutConfigFixture,
  customerIdFixture,
  insufficientStockErrorFixture,
  pendingTransactionFixture,
  productIdFixture,
} from '@/services/fixtures';
import { POLL_INTERVAL_MS } from './checkoutConstants';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { emptyShippingAddress, goToStep, initialCheckoutState, resetCheckout, startCheckout, type CheckoutState } from './checkoutSlice';
import { payTransaction, pollTransaction, stopPolling } from './checkoutThunks';

const readyState: CheckoutState = {
  ...initialCheckoutState,
  step: 'summary',
  productId: productIdFixture,
  quantity: 2,
  customerId: customerIdFixture,
  shippingAddress: { ...emptyShippingAddress, recipientName: 'Jane Doe', recipientPhone: '+573001234567', addressLine1: 'Calle 1', city: 'Medellin', region: 'Antioquia' },
  idempotencyKey: 'key-1',
  config: { status: 'succeeded', data: checkoutConfigFixture, error: null, requestId: null },
  acceptedTerms: { endUserPolicy: true, personalDataAuth: true },
};

function setup(checkout: Partial<CheckoutState> = {}) {
  const created = createTestStore({ preloadedState: { checkout: { ...readyState, ...checkout } } });
  created.vault.set('tok_secret_1');
  return created;
}

describe('payTransaction', () => {
  it('sends the token, acceptance tokens and idempotency key, with no card fields and no amounts', async () => {
    const { store, api } = setup();
    api.createTransaction.mockResolvedValue(ok(pendingTransactionFixture, 201));

    await store.dispatch(payTransaction());

    expect(api.createTransaction).toHaveBeenCalledTimes(1);
    const [body, key] = api.createTransaction.mock.calls[0];
    expect(key).toBe('key-1');
    expect(body.payment).toEqual({
      cardToken: 'tok_secret_1',
      installments: 1,
      acceptanceToken: checkoutConfigFixture.acceptance.endUserPolicy.acceptanceToken,
      personalDataAuthToken: checkoutConfigFixture.acceptance.personalDataAuth.acceptanceToken,
    });
    expect(Object.keys(body).sort()).toEqual(['customerId', 'payment', 'productId', 'quantity', 'shippingAddress']);
    expect(body.shippingAddress).not.toHaveProperty('addressLine2');
    expect(JSON.stringify(body)).not.toMatch(/cvc|expiry|holder|cardNumber|AmountInCents|totalInCents/i);
  });

  it('stores the transaction, clears the vault and goes to paying', async () => {
    const { store, api, vault } = setup();
    api.createTransaction.mockResolvedValue(ok(pendingTransactionFixture, 201));

    await store.dispatch(payTransaction());

    const { checkout } = store.getState();
    expect(checkout.transaction).toEqual({ id: pendingTransactionFixture.id, status: 'PENDING' });
    expect(checkout.result).toEqual(pendingTransactionFixture);
    expect(checkout.step).toBe('paying');
    expect(checkout.payment.status).toBe('succeeded');
    expect(vault.get()).toBeNull();
    expect(checkout.idempotencyKey).toBe('key-1');
  });

  it('goes to result and drops the idempotency key when the status is already final', async () => {
    const { store, api, vault } = setup();
    api.createTransaction.mockResolvedValue(ok(approvedTransactionFixture, 200));

    await store.dispatch(payTransaction());

    const { checkout } = store.getState();
    expect(checkout.step).toBe('result');
    expect(checkout.transaction).toEqual({ id: approvedTransactionFixture.id, status: 'APPROVED' });
    expect(checkout.result).toEqual(approvedTransactionFixture);
    expect(checkout.idempotencyKey).toBeNull();
    expect(vault.get()).toBeNull();
  });

  it('sends one request on a double dispatch', async () => {
    const { store, api } = setup();
    api.createTransaction.mockResolvedValue(ok(pendingTransactionFixture, 201));

    await Promise.all([store.dispatch(payTransaction()), store.dispatch(payTransaction())]);

    expect(api.createTransaction).toHaveBeenCalledTimes(1);
  });

  it('does nothing while a non-final transaction exists', async () => {
    const { store, api } = setup({ transaction: { id: 't1', status: 'PENDING' } });

    await store.dispatch(payTransaction());

    expect(api.createTransaction).not.toHaveBeenCalled();
  });

  it('does nothing without the acceptance tokens', async () => {
    const { store, api } = setup({ config: { status: 'idle', data: null, error: null, requestId: null } });

    await store.dispatch(payTransaction());

    expect(api.createTransaction).not.toHaveBeenCalled();
  });

  it('goes back to the form asking for the card again when the token is missing', async () => {
    const { store, api, vault } = setup();
    vault.clear();

    await store.dispatch(payTransaction());

    expect(api.createTransaction).not.toHaveBeenCalled();
    expect(store.getState().checkout.step).toBe('form');
    expect(store.getState().checkout.cardReentryRequired).toBe(true);
  });

  it('keeps the token and the key after a network error and retries with both', async () => {
    const { store, api, vault } = setup();
    api.createTransaction.mockResolvedValueOnce(fail({ code: 'NETWORK_ERROR', status: 0 }));
    api.createTransaction.mockResolvedValueOnce(ok(pendingTransactionFixture, 201));

    await store.dispatch(payTransaction());
    expect(store.getState().checkout.payment).toMatchObject({ status: 'failed', error: { code: 'NETWORK_ERROR' } });
    expect(store.getState().checkout.step).toBe('summary');
    expect(vault.get()).toBe('tok_secret_1');

    await store.dispatch(payTransaction());

    expect(api.createTransaction).toHaveBeenCalledTimes(2);
    expect(api.createTransaction.mock.calls[1][1]).toBe('key-1');
    expect(api.createTransaction.mock.calls[1][0].payment.cardToken).toBe('tok_secret_1');
    expect(store.getState().checkout.step).toBe('paying');
  });

  it('clears the vault and the key when the backend answers with an error', async () => {
    const { store, api, vault } = setup();
    api.createTransaction.mockResolvedValue(
      fail({ code: 'INSUFFICIENT_STOCK', status: 409, details: insufficientStockErrorFixture.details }),
    );

    await store.dispatch(payTransaction());

    expect(vault.get()).toBeNull();
    expect(store.getState().checkout.payment.error?.code).toBe('INSUFFICIENT_STOCK');
    expect(store.getState().checkout.idempotencyKey).toBeNull();
    expect(store.getState().checkout.step).toBe('summary');
  });

  it('leaves no token in the state', async () => {
    const { store, api } = setup();
    api.createTransaction.mockResolvedValue(ok(pendingTransactionFixture, 201));

    await store.dispatch(payTransaction());

    expect(JSON.stringify(store.getState())).not.toContain('tok_secret_1');
  });
});

describe('payTransaction error classes', () => {
  it('keeps the key and the token after a 500 and retries with both', async () => {
    const { store, api, vault } = setup();
    api.createTransaction.mockResolvedValueOnce(fail({ code: 'INTERNAL_ERROR', status: 500 }));
    api.createTransaction.mockResolvedValueOnce(ok(pendingTransactionFixture, 201));

    await store.dispatch(payTransaction());
    expect(vault.get()).toBe('tok_secret_1');
    expect(store.getState().checkout.idempotencyKey).toBe('key-1');

    await store.dispatch(payTransaction());

    expect(api.createTransaction.mock.calls[1][1]).toBe('key-1');
    expect(api.createTransaction.mock.calls[1][0].payment.cardToken).toBe('tok_secret_1');
  });

  it('keeps the key for an unknown code', async () => {
    const { store, api } = setup();
    api.createTransaction.mockResolvedValue(fail({ code: 'SOMETHING_NEW', status: 418 }));

    await store.dispatch(payTransaction());

    expect(store.getState().checkout.idempotencyKey).toBe('key-1');
  });

  it('keeps the key but clears the token when the key was reused with another body', async () => {
    const { store, api, vault } = setup();
    api.createTransaction.mockResolvedValue(fail({ code: 'IDEMPOTENCY_KEY_REUSED', status: 409 }));

    await store.dispatch(payTransaction());

    expect(store.getState().checkout.idempotencyKey).toBe('key-1');
    expect(vault.get()).toBeNull();
  });
});

describe('a reused key that names the existing transaction', () => {
  const reused = () =>
    fail<never>({ code: 'IDEMPOTENCY_KEY_REUSED', status: 409, details: { transactionId: pendingTransactionFixture.id } });

  afterEach(() => {
    stopPolling();
    jest.useRealTimers();
  });

  it('follows that transaction: paying, key kept, token cleared, payment idle', async () => {
    const { store, api, vault } = setup();
    api.createTransaction.mockResolvedValue(reused());

    await store.dispatch(payTransaction());

    const { checkout } = store.getState();
    expect(checkout.transaction).toEqual({ id: pendingTransactionFixture.id, status: 'PENDING' });
    expect(checkout.step).toBe('paying');
    expect(checkout.payment).toEqual({ status: 'idle', error: null });
    expect(checkout.idempotencyKey).toBe('key-1');
    expect(vault.get()).toBeNull();
  });

  it('polls it to the result without a second POST', async () => {
    jest.useFakeTimers();
    const { store, api } = setup();
    api.createTransaction.mockResolvedValue(reused());
    api.getTransaction.mockResolvedValue(ok(approvedTransactionFixture));

    await store.dispatch(payTransaction());
    const done = store.dispatch(pollTransaction(pendingTransactionFixture.id));
    await jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    await done;

    expect(store.getState().checkout.step).toBe('result');
    expect(api.createTransaction).toHaveBeenCalledTimes(1);
  });

  it('still blocks the payment when the answer has no transaction id', async () => {
    const { store, api } = setup();
    api.createTransaction.mockResolvedValue(fail({ code: 'IDEMPOTENCY_KEY_REUSED', status: 409, details: { transactionId: 5 } }));

    await store.dispatch(payTransaction());

    const { checkout } = store.getState();
    expect(checkout.step).toBe('summary');
    expect(checkout.transaction).toBeNull();
    expect(checkout.payment.status).toBe('failed');
  });
});

describe('idempotency key lifetime', () => {
  it('is dropped when a new checkout starts or the checkout is reset', () => {
    const { store } = setup();
    store.dispatch(startCheckout({ productId: productIdFixture, quantity: 1 }));
    expect(store.getState().checkout.idempotencyKey).toBeNull();

    const second = setup();
    second.store.dispatch(resetCheckout());
    expect(second.store.getState().checkout.idempotencyKey).toBeNull();
  });

  it('survives leaving the summary, so a refresh or retry reuses it', () => {
    const { store } = setup();
    store.dispatch(goToStep('form'));
    expect(store.getState().checkout.idempotencyKey).toBe('key-1');
  });
});
