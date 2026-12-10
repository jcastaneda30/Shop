import { approvedTransactionFixture, checkoutConfigFixture, customerIdFixture, pendingTransactionFixture, productIdFixture } from '@/services/fixtures';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { POLL_INTERVAL_MS, POLL_MAX_ATTEMPTS } from './checkoutConstants';
import { emptyShippingAddress, initialCheckoutState, resetCheckout, type CheckoutState } from './checkoutSlice';
import { payTransaction, pollTransaction, startPolling, stopPolling } from './checkoutThunks';

const pending: CheckoutState = {
  ...initialCheckoutState,
  step: 'paying',
  idempotencyKey: 'key-1',
  transaction: { id: pendingTransactionFixture.id, status: 'PENDING' },
};

function setup() {
  return createTestStore({ preloadedState: { checkout: pending } });
}

const tick = (times = 1) => jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS * times);

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  stopPolling();
  jest.useRealTimers();
});

describe('pollTransaction', () => {
  it('waits one interval, then stops on a final status and goes to the result', async () => {
    const { store, api } = setup();
    api.getTransaction
      .mockResolvedValueOnce(ok(pendingTransactionFixture))
      .mockResolvedValueOnce(ok(pendingTransactionFixture))
      .mockResolvedValueOnce(ok(approvedTransactionFixture));
    const done = store.dispatch(pollTransaction(pending.transaction!.id));

    await tick(1);
    expect(api.getTransaction).toHaveBeenCalledTimes(1);
    await tick(2);
    await done;

    expect(api.getTransaction).toHaveBeenCalledTimes(3);
    const { checkout } = store.getState();
    expect(checkout.transaction?.status).toBe('APPROVED');
    expect(checkout.result).toEqual(approvedTransactionFixture);
    expect(checkout.step).toBe('result');
    expect(checkout.idempotencyKey).toBeNull();
    expect(checkout.polling.exhausted).toBe(false);
    await tick(5);
    expect(api.getTransaction).toHaveBeenCalledTimes(3);
  });

  it('is exhausted after the attempt limit and keeps the transaction PENDING', async () => {
    const { store, api } = setup();
    api.getTransaction.mockResolvedValue(ok(pendingTransactionFixture));
    const done = store.dispatch(pollTransaction(pending.transaction!.id));

    await tick(POLL_MAX_ATTEMPTS + 5);
    await done;

    expect(api.getTransaction).toHaveBeenCalledTimes(POLL_MAX_ATTEMPTS);
    const { checkout } = store.getState();
    expect(checkout.polling).toEqual({ attempts: POLL_MAX_ATTEMPTS, exhausted: true, requestId: null });
    expect(checkout.transaction).toEqual({ id: pending.transaction!.id, status: 'PENDING' });
    expect(checkout.step).toBe('paying');
    expect(checkout.idempotencyKey).toBe('key-1');
  });

  it('counts a network error as an attempt and keeps polling', async () => {
    const { store, api } = setup();
    api.getTransaction
      .mockResolvedValueOnce(fail({ code: 'NETWORK_ERROR' }))
      .mockResolvedValueOnce(ok(approvedTransactionFixture));
    const done = store.dispatch(pollTransaction(pending.transaction!.id));

    await tick(2);
    await done;

    expect(api.getTransaction).toHaveBeenCalledTimes(2);
    expect(store.getState().checkout.transaction?.status).toBe('APPROVED');
  });

  it('stops when cancelled and passes the abort signal', async () => {
    const { store, api } = setup();
    api.getTransaction.mockResolvedValue(ok(pendingTransactionFixture));
    store.dispatch(startPolling(pending.transaction!.id));
    await tick(2);
    expect(api.getTransaction).toHaveBeenCalledTimes(2);
    expect(api.getTransaction.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);

    stopPolling();
    await tick(5);

    expect(api.getTransaction).toHaveBeenCalledTimes(2);
    expect(store.getState().checkout.polling.exhausted).toBe(false);
    expect(store.getState().checkout.polling.requestId).toBeNull();
  });

  it('ignores a response that arrives after the checkout was reset', async () => {
    const { store, api } = setup();
    let resolve!: (value: ReturnType<typeof ok>) => void;
    api.getTransaction.mockReturnValue(new Promise((r) => (resolve = r)) as never);
    const done = store.dispatch(pollTransaction(pending.transaction!.id));
    await tick(1);

    store.dispatch(resetCheckout());
    resolve(ok(approvedTransactionFixture));
    await done;

    expect(store.getState().checkout.transaction).toBeNull();
    expect(store.getState().checkout.step).toBe('idle');
  });

  it('does not start a second poll while one runs, and a new one starts from attempt 0', async () => {
    const { store, api } = setup();
    api.getTransaction.mockResolvedValue(ok(pendingTransactionFixture));
    store.dispatch(startPolling(pending.transaction!.id));
    store.dispatch(startPolling(pending.transaction!.id));
    await tick(1);
    expect(api.getTransaction).toHaveBeenCalledTimes(1);

    stopPolling();
    store.dispatch(startPolling(pending.transaction!.id));
    expect(store.getState().checkout.polling.attempts).toBe(0);
  });

  it('starts after a payment that returns PENDING, and not after a final one', async () => {
    const ready: CheckoutState = {
      ...initialCheckoutState,
      step: 'summary',
      productId: productIdFixture,
      customerId: customerIdFixture,
      shippingAddress: { ...emptyShippingAddress, recipientName: 'Jane Doe', recipientPhone: '+573001234567', addressLine1: 'Calle 1', city: 'Medellin', region: 'Antioquia' },
      idempotencyKey: 'key-1',
      config: { status: 'succeeded', data: checkoutConfigFixture, error: null, requestId: null },
    };
    const { store, api, vault } = createTestStore({ preloadedState: { checkout: ready } });
    vault.set('tok_1');
    api.createTransaction.mockResolvedValue(ok(pendingTransactionFixture, 201));
    api.getTransaction.mockResolvedValue(ok(approvedTransactionFixture));

    await store.dispatch(payTransaction());
    await tick(1);

    expect(api.getTransaction).toHaveBeenCalledWith(pendingTransactionFixture.id, expect.anything());
    expect(store.getState().checkout.step).toBe('result');

    const other = createTestStore({ preloadedState: { checkout: ready } });
    other.vault.set('tok_1');
    other.api.createTransaction.mockResolvedValue(ok(approvedTransactionFixture, 201));
    await other.store.dispatch(payTransaction());
    await tick(1);
    expect(other.api.getTransaction).not.toHaveBeenCalled();
  });
});
