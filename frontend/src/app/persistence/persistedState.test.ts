import { goToStep, initialCheckoutState, startCheckout, type CheckoutState } from '@/features/checkout/checkoutSlice';
import { initialProductsState } from '@/features/products/productsSlice';
import type { ApiClient } from '@/services/apiClient';
import { createAppStore, type RootState } from '../store';
import {
  loadPersistedState,
  PERSISTED_STATE_KEY,
  persistStore,
  recoverFromRefresh,
  savePersistedState,
  selectPersistedState,
} from './persistedState';

const fullCheckout: CheckoutState = {
  ...initialCheckoutState,
  step: 'paying',
  productId: '6f1c1f9e-6f5e-4a51-9a59-3d2b6a3c1e11',
  quantity: 2,
  customerId: '0b8e7d0c-1b0e-4a8e-9a43-55f8c3f7a001',
  customer: { fullName: 'Jane Doe', email: 'jane@example.com', phone: '+573001234567' },
  shippingAddress: {
    recipientName: 'Jane Doe',
    recipientPhone: '+573001234567',
    addressLine1: 'Calle 123 # 45-67',
    addressLine2: 'Apto 301',
    city: 'Medellín',
    region: 'Antioquia',
    postalCode: '050021',
    country: 'CO',
  },
  transaction: { id: '9d3c2b1a-7e6f-4d5c-8b4a-3f2e1d0c9b8a', status: 'PENDING' },
  idempotencyKey: '3b241101-e2bb-4255-8caf-4136c566a962',
};

// Everything in the checkout slice except the request, config and tokenization state, which is never persisted.
const {
  registration: _registration,
  registeredCustomer: _registeredCustomer,
  config: _config,
  tokenization: _tokenization,
  quote: _quote,
  acceptedTerms: _acceptedTerms,
  payment: _payment,
  cardReentryRequired: _cardReentryRequired,
  polling: _polling,
  result: _result,
  ...persistedCheckout
} = fullCheckout;

function rootStateWith(checkout: CheckoutState): RootState {
  return { checkout, products: initialProductsState };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: jest.fn((key: string) => values.get(key) ?? null),
    setItem: jest.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
}

function storedValue(checkout: unknown = persistedCheckout, version: unknown = 1) {
  return { [PERSISTED_STATE_KEY]: JSON.stringify({ version, checkout }) };
}

function allKeys(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) {
    return [];
  }
  return Object.entries(value).flatMap(([key, child]) => [key, ...allKeys(child)]);
}

const fakeExtra = {
  api: {} as ApiClient,
  cardTokenVault: { get: () => null, set: () => undefined, clear: () => undefined },
  paymentGateway: { tokenizeCard: jest.fn() },
};

describe('selectPersistedState', () => {
  it('returns only the whitelisted checkout fields with the version', () => {
    const stateWithExtraField = rootStateWith({ ...fullCheckout, ...{ notWhitelisted: 'x' } });

    expect(selectPersistedState(stateWithExtraField)).toEqual({ version: 1, checkout: persistedCheckout });
  });

  it('never persists a key that looks like card data or a token', () => {
    const keys = allKeys(selectPersistedState(rootStateWith(fullCheckout)));

    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(key.toLowerCase()).not.toMatch(/card|cvc|number|token/);
    }
  });
});

describe('loadPersistedState', () => {
  it('restores a valid stored checkout', () => {
    const storage = memoryStorage(storedValue(persistedCheckout));

    expect(loadPersistedState(storage)).toEqual({ checkout: fullCheckout });
  });

  it('restores a checkout without customer, shipping or transaction', () => {
    const storage = memoryStorage(storedValue(initialCheckoutState));

    expect(loadPersistedState(storage)).toEqual({ checkout: initialCheckoutState });
  });

  it.each([
    ['nothing is stored', {}],
    ['the value is not json', { [PERSISTED_STATE_KEY]: '{broken' }],
    ['the version is different', storedValue(persistedCheckout, 2)],
    ['the value is not an object', { [PERSISTED_STATE_KEY]: '"text"' }],
    ['the checkout is missing', { [PERSISTED_STATE_KEY]: JSON.stringify({ version: 1 }) }],
    ['the step is unknown', storedValue({ ...persistedCheckout, step: 'shipping' })],
    ['the quantity is not a positive integer', storedValue({ ...persistedCheckout, quantity: 0 })],
    ['the product id is a number', storedValue({ ...persistedCheckout, productId: 7 })],
    ['the customer is broken', storedValue({ ...persistedCheckout, customer: { fullName: 'Jane' } })],
    [
      'the shipping country is not CO',
      storedValue({ ...persistedCheckout, shippingAddress: { ...fullCheckout.shippingAddress, country: 'US' } }),
    ],
    [
      'the transaction status is unknown',
      storedValue({ ...persistedCheckout, transaction: { id: 'x', status: 'PAID' } }),
    ],
    ['the idempotency key is a number', storedValue({ ...persistedCheckout, idempotencyKey: 1 })],
    ['a field is missing', storedValue({ ...persistedCheckout, customerId: undefined })],
  ])('returns undefined when %s', (_label, stored) => {
    expect(loadPersistedState(memoryStorage(stored))).toBeUndefined();
  });

  it('returns undefined when the storage cannot be read', () => {
    const storage = {
      getItem: () => {
        throw new Error('blocked');
      },
    };

    expect(loadPersistedState(storage)).toBeUndefined();
  });
});

describe('savePersistedState', () => {
  it('writes the whitelist under the versioned key', () => {
    const storage = memoryStorage();

    savePersistedState(storage, rootStateWith(fullCheckout));

    expect(storage.setItem).toHaveBeenCalledWith(
      PERSISTED_STATE_KEY,
      JSON.stringify({ version: 1, checkout: persistedCheckout }),
    );
  });

  it('ignores a storage that cannot be written', () => {
    const storage = {
      setItem: () => {
        throw new Error('quota exceeded');
      },
    };

    expect(() => savePersistedState(storage, rootStateWith(fullCheckout))).not.toThrow();
  });
});

describe('persistStore', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('writes the latest state once per throttle window', () => {
    const storage = memoryStorage();
    const store = createAppStore({ extra: fakeExtra });
    persistStore(store, storage, 500);

    store.dispatch(startCheckout({ productId: fullCheckout.productId ?? '', quantity: 2 }));
    store.dispatch(goToStep('summary'));
    expect(storage.setItem).not.toHaveBeenCalled();

    jest.advanceTimersByTime(500);

    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(loadPersistedState(storage)?.checkout).toMatchObject({ step: 'summary', quantity: 2 });
  });

  it('stops writing after unsubscribe', () => {
    const storage = memoryStorage();
    const store = createAppStore({ extra: fakeExtra });
    const unsubscribe = persistStore(store, storage, 500);

    store.dispatch(goToStep('form'));
    unsubscribe();
    jest.advanceTimersByTime(500);

    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('round-trips a refresh: a new store starts from what was persisted', () => {
    const storage = memoryStorage();
    const store = createAppStore({ extra: fakeExtra });
    persistStore(store, storage, 500);
    store.dispatch(startCheckout({ productId: fullCheckout.productId ?? '', quantity: 3 }));
    jest.advanceTimersByTime(500);

    const refreshed = createAppStore({ extra: fakeExtra, preloadedState: loadPersistedState(storage) });

    expect(refreshed.getState().checkout).toMatchObject({ step: 'form', quantity: 3 });
  });
});

describe('recoverFromRefresh', () => {
  const loaded = (step: CheckoutState['step'], transaction: CheckoutState['transaction'] = null) => ({
    checkout: { ...fullCheckout, step, transaction },
  });

  it.each(['summary', 'paying'] as const)('sends %s without a transaction back to the form', (step) => {
    const recovered = recoverFromRefresh(loaded(step));

    expect(recovered?.checkout).toMatchObject({
      step: 'form',
      cardReentryRequired: true,
      customerId: fullCheckout.customerId,
      customer: fullCheckout.customer,
    });
  });

  it('keeps a paying step that already has a transaction', () => {
    const state = loaded('paying', fullCheckout.transaction);

    expect(recoverFromRefresh(state)).toBe(state);
  });

  it('keeps steps that need no token and handles an empty storage', () => {
    const state = loaded('form');

    expect(recoverFromRefresh(state)).toBe(state);
    expect(recoverFromRefresh(undefined)).toBeUndefined();
  });
});
