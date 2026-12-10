import { act, screen } from '@testing-library/react';
import { loadPersistedState, recoverFromRefresh, savePersistedState } from '@/app/persistence/persistedState';
import { routes } from '@/app/router';
import type { RootState } from '@/app/store';
import {
  approvedTransactionFixture,
  checkoutConfigFixture,
  pendingTransactionFixture,
  productFixture,
  productIdFixture,
  quoteFixture,
} from '@/services/fixtures';
import { createTestStore, ok } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { POLL_INTERVAL_MS } from './checkoutConstants';
import { initialCheckoutState, type CheckoutState } from './checkoutSlice';

const customer = { fullName: 'Ana Gomez', email: 'ana@example.com', phone: '3001234567' };

// Simulates a refresh: the state before it goes through localStorage, as in main.tsx.
function refreshWith(checkout: Partial<CheckoutState>) {
  const storage = new Map<string, string>();
  const fakeStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  };
  const before = { checkout: { ...initialCheckoutState, productId: productIdFixture, quantity: 1, ...checkout } } as RootState;
  savePersistedState(fakeStorage, before);
  const created = createTestStore({ preloadedState: recoverFromRefresh(loadPersistedState(fakeStorage)) });
  created.api.getProduct.mockResolvedValue(ok(productFixture));
  created.api.getQuote.mockResolvedValue(ok(quoteFixture));
  created.api.getCheckoutConfig.mockResolvedValue(ok(checkoutConfigFixture));
  return created;
}

const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('useCheckoutRecovery', () => {
  it('resumes polling of a PENDING transaction on its product page and never sends a second payment', async () => {
    const { store, api } = refreshWith({
      step: 'paying',
      idempotencyKey: 'key-1',
      transaction: { id: pendingTransactionFixture.id, status: 'PENDING' },
    });
    api.getTransaction.mockResolvedValue(ok(approvedTransactionFixture));

    const { router } = renderRoutes(routes, { path: '/', store });
    await advance(0);
    expect(router.state.location.pathname).toBe(`/products/${productIdFixture}`);
    expect(store.getState().checkout.step).toBe('paying');

    await advance(POLL_INTERVAL_MS);

    expect(api.getTransaction).toHaveBeenCalledWith(pendingTransactionFixture.id, expect.anything());
    expect(api.createTransaction).not.toHaveBeenCalled();
    expect(store.getState().checkout.step).toBe('result');
  });

  it('shows the result of a final transaction after loading it once', async () => {
    const { store, api } = refreshWith({
      step: 'result',
      transaction: { id: approvedTransactionFixture.id, status: 'APPROVED' },
    });
    api.getTransaction.mockResolvedValue(ok(approvedTransactionFixture));

    const { router } = renderRoutes(routes, { path: '/', store });
    await advance(0);

    expect(router.state.location.pathname).toBe(`/products/${productIdFixture}`);
    expect(api.getTransaction).toHaveBeenCalledTimes(1);
    expect(api.createTransaction).not.toHaveBeenCalled();
    expect(store.getState().checkout.result).toEqual(approvedTransactionFixture);
    expect(await screen.findByRole('heading', { name: /approved/i })).toBeInTheDocument();
  });

  it('goes back to polling when the stored final status is not final at the backend', async () => {
    const { store, api } = refreshWith({
      step: 'result',
      transaction: { id: pendingTransactionFixture.id, status: 'APPROVED' },
    });
    api.getTransaction.mockResolvedValue(ok(pendingTransactionFixture));

    renderRoutes(routes, { path: '/', store });
    await advance(0);

    expect(store.getState().checkout.step).toBe('paying');
    expect(store.getState().checkout.transaction?.status).toBe('PENDING');
    expect(api.createTransaction).not.toHaveBeenCalled();
  });

  it('sends a refresh on the summary back to the form, asking for the card again', async () => {
    const { store, vault } = refreshWith({ step: 'summary', customer });

    const { router } = renderRoutes(routes, { path: '/', store });
    await advance(0);

    expect(router.state.location.pathname).toBe(`/products/${productIdFixture}`);
    expect(store.getState().checkout.step).toBe('form');
    expect(vault.get()).toBeNull();
    expect(screen.getByText('For your security, please enter your card again.')).toBeInTheDocument();
  });

  it('reopens the modal with the customer data after a refresh on the form', async () => {
    const { store } = refreshWith({ step: 'form', customer });

    const { router } = renderRoutes(routes, { path: '/', store });
    await advance(0);

    expect(router.state.location.pathname).toBe(`/products/${productIdFixture}`);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText(/full name/i)).toHaveValue('Ana Gomez');
  });

  it('does nothing when there is no checkout in progress', async () => {
    const { store } = refreshWith({ step: 'idle', productId: null });

    const { router } = renderRoutes(routes, { path: '/', store });
    await advance(0);

    expect(router.state.location.pathname).toBe('/');
  });

  it('runs only once, so a later step change during a normal purchase does not navigate', async () => {
    const { store } = refreshWith({ step: 'idle' });
    const { router } = renderRoutes(routes, { path: '/', store });
    await advance(0);
    expect(router.state.location.pathname).toBe('/');

    await act(async () => {
      store.dispatch({ type: 'checkout/startCheckout', payload: { productId: productIdFixture, quantity: 1 } });
    });

    expect(router.state.location.pathname).toBe('/');
  });
});
