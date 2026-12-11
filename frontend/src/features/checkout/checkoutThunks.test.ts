import { checkoutConfigFixture, customerFixture, customerInputFixture } from '@/services/fixtures';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { goToStep, saveCustomer } from './checkoutSlice';
import { fetchCheckoutConfig, registerCustomer, tokenizeCard } from './checkoutThunks';
import type { CardFields } from '@/lib/cardValidation';

function storeWithCustomer() {
  const { store, api, vault } = createTestStore();
  store.dispatch(saveCustomer({ fullName: ' Jane Doe ', email: ' jane@example.com', phone: '+573001234567 ' }));
  return { store, api, vault };
}

describe('registerCustomer', () => {
  it('sends the trimmed customer and stores the returned id', async () => {
    const { store, api } = storeWithCustomer();
    api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));

    const result = await store.dispatch(registerCustomer());

    expect(result.meta.requestStatus).toBe('fulfilled');
    expect(api.registerCustomer).toHaveBeenCalledWith(customerInputFixture);
    expect(store.getState().checkout.customerId).toBe(customerFixture.id);
    expect(store.getState().checkout.registration).toEqual({ status: 'succeeded', error: null });
  });

  it('stores the error with its details', async () => {
    const { store, api } = storeWithCustomer();
    api.registerCustomer.mockResolvedValue(
      fail({ code: 'VALIDATION_ERROR', message: 'Invalid', details: { fields: ['email'] } }),
    );

    const result = await store.dispatch(registerCustomer());

    expect(result.meta.requestStatus).toBe('rejected');
    expect(store.getState().checkout.registration).toEqual({
      status: 'failed',
      error: { code: 'VALIDATION_ERROR', message: 'Invalid', details: { fields: ['email'] } },
    });
    expect(store.getState().checkout.customerId).toBeNull();
  });

  it('sends a single request while one is in flight', async () => {
    const { store, api } = storeWithCustomer();
    api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));

    await Promise.all([store.dispatch(registerCustomer()), store.dispatch(registerCustomer())]);

    expect(api.registerCustomer).toHaveBeenCalledTimes(1);
  });

  it('does nothing without customer data', async () => {
    const { store, api } = createTestStore();

    await store.dispatch(registerCustomer());

    expect(api.registerCustomer).not.toHaveBeenCalled();
  });
});

describe('registerCustomer when the customer was already registered', () => {
  it('skips the request while the customer data did not change', async () => {
    const { store, api } = storeWithCustomer();
    api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));
    await store.dispatch(registerCustomer());

    const result = await store.dispatch(registerCustomer());

    expect(result.meta.requestStatus).toBe('fulfilled');
    expect(api.registerCustomer).toHaveBeenCalledTimes(1);
    expect(store.getState().checkout.customerId).toBe(customerFixture.id);
  });

  it('registers again when the customer data changed', async () => {
    const { store, api } = storeWithCustomer();
    api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));
    await store.dispatch(registerCustomer());
    store.dispatch(saveCustomer({ email: 'other@example.com' }));

    await store.dispatch(registerCustomer());

    expect(api.registerCustomer).toHaveBeenCalledTimes(2);
  });

  it('treats whitespace-only edits as no change', async () => {
    const { store, api } = storeWithCustomer();
    api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));
    await store.dispatch(registerCustomer());
    store.dispatch(saveCustomer({ fullName: 'Jane Doe   ' }));

    await store.dispatch(registerCustomer());

    expect(api.registerCustomer).toHaveBeenCalledTimes(1);
  });
});

describe('fetchCheckoutConfig', () => {
  it('stores the config', async () => {
    const { store, api } = createTestStore();
    api.getCheckoutConfig.mockResolvedValue(ok(checkoutConfigFixture));

    await store.dispatch(fetchCheckoutConfig());

    expect(store.getState().checkout.config).toEqual({
      status: 'succeeded',
      data: checkoutConfigFixture,
      error: null,
      requestId: null,
    });
  });

  it('stores PAYMENT_GATEWAY_UNAVAILABLE as the error', async () => {
    const { store, api } = createTestStore();
    api.getCheckoutConfig.mockResolvedValue(
      fail({ code: 'PAYMENT_GATEWAY_UNAVAILABLE', status: 502, message: 'Gateway down' }),
    );

    await store.dispatch(fetchCheckoutConfig());

    expect(store.getState().checkout.config).toEqual({
      status: 'failed',
      data: null,
      error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE', message: 'Gateway down' },
      requestId: null,
    });
  });

  it('asks again every time, so fees and acceptance tokens do not go stale', async () => {
    const { store, api } = createTestStore();
    api.getCheckoutConfig.mockResolvedValue(ok(checkoutConfigFixture));
    await store.dispatch(fetchCheckoutConfig());
    api.getCheckoutConfig.mockResolvedValue(ok({ ...checkoutConfigFixture, baseFeeInCents: 1 }));

    await store.dispatch(fetchCheckoutConfig());

    expect(api.getCheckoutConfig).toHaveBeenCalledTimes(2);
    expect(store.getState().checkout.config.data?.baseFeeInCents).toBe(1);
  });

  it('keeps the previous config while it refreshes', async () => {
    const { store, api } = createTestStore();
    api.getCheckoutConfig.mockResolvedValue(ok(checkoutConfigFixture));
    await store.dispatch(fetchCheckoutConfig());
    api.getCheckoutConfig.mockReturnValue(new Promise(() => undefined));

    void store.dispatch(fetchCheckoutConfig());

    expect(store.getState().checkout.config).toMatchObject({ status: 'loading', data: checkoutConfigFixture });
  });

  it('sends one request while one is in flight', async () => {
    const { store, api } = createTestStore();
    api.getCheckoutConfig.mockResolvedValue(ok(checkoutConfigFixture));

    await Promise.all([store.dispatch(fetchCheckoutConfig()), store.dispatch(fetchCheckoutConfig())]);

    expect(api.getCheckoutConfig).toHaveBeenCalledTimes(1);
  });

  it('ignores a response that is not the latest request', async () => {
    const { store, api } = createTestStore();
    api.getCheckoutConfig.mockReturnValue(new Promise(() => undefined));
    void store.dispatch(fetchCheckoutConfig());

    store.dispatch(fetchCheckoutConfig.fulfilled({ ...checkoutConfigFixture, baseFeeInCents: 7 }, 'stale-id'));
    store.dispatch(fetchCheckoutConfig.rejected(null, 'stale-id', undefined, { code: 'X', message: 'x' }));

    expect(store.getState().checkout.config).toMatchObject({ status: 'loading', error: null });
    expect(store.getState().checkout.config.data?.baseFeeInCents).not.toBe(7);
  });
});

const card: CardFields = { number: '4242 4242 4242 4242', expiry: '12/29', cvc: '123', holder: 'Jane Doe' };
const tokenResult = { token: 'tok_secret_1', brand: 'VISA', lastFour: '4242' };

function storeWithConfig() {
  const created = createTestStore();
  created.api.getCheckoutConfig.mockResolvedValue(ok(checkoutConfigFixture));
  return created;
}

describe('tokenizeCard', () => {
  it('tokenizes with the config public key, fills the vault and goes to the summary', async () => {
    const { store, api, gateway, vault } = storeWithConfig();
    gateway.tokenizeCard.mockResolvedValue(ok(tokenResult, 201));
    store.dispatch(goToStep('form'));
    await store.dispatch(fetchCheckoutConfig());

    const result = await store.dispatch(tokenizeCard(card));

    expect(result.meta.requestStatus).toBe('fulfilled');
    expect(gateway.tokenizeCard).toHaveBeenCalledWith(card, checkoutConfigFixture.publicKey, checkoutConfigFixture.tokenizationKey);
    expect(api.getCheckoutConfig).toHaveBeenCalledTimes(1);
    expect(vault.get()).toBe('tok_secret_1');
    const { checkout } = store.getState();
    expect(checkout.step).toBe('summary');
    expect(checkout.tokenization).toEqual({
      status: 'succeeded',
      error: null,
      card: { brand: 'VISA', lastFour: '4242' },
    });
  });

  it('keeps the token and the card out of the store', async () => {
    const { store, gateway } = storeWithConfig();
    gateway.tokenizeCard.mockResolvedValue(ok(tokenResult, 201));

    await store.dispatch(tokenizeCard(card));

    const serialized = JSON.stringify(store.getState());
    expect(serialized).not.toContain('tok_secret_1');
    expect(serialized).not.toContain('4242 4242');
    expect(serialized).not.toContain('"cvc"');
  });

  it('loads the config first when the modal did not', async () => {
    const { store, api, gateway } = storeWithConfig();
    gateway.tokenizeCard.mockResolvedValue(ok(tokenResult, 201));

    await store.dispatch(tokenizeCard(card));

    expect(api.getCheckoutConfig).toHaveBeenCalledTimes(1);
    expect(gateway.tokenizeCard).toHaveBeenCalledWith(card, checkoutConfigFixture.publicKey, checkoutConfigFixture.tokenizationKey);
  });

  it('fails without a gateway call when the config cannot be loaded', async () => {
    const { store, api, gateway } = createTestStore();
    api.getCheckoutConfig.mockResolvedValue(fail({ code: 'PAYMENT_GATEWAY_UNAVAILABLE', status: 502 }));

    const result = await store.dispatch(tokenizeCard(card));

    expect(result.meta.requestStatus).toBe('rejected');
    expect(gateway.tokenizeCard).not.toHaveBeenCalled();
    expect(store.getState().checkout.tokenization.status).toBe('failed');
  });

  it('stays on the form with a generic error when the gateway fails', async () => {
    const { store, gateway, vault } = storeWithConfig();
    gateway.tokenizeCard.mockResolvedValue(fail({ code: 'TOKENIZATION_FAILED', status: 422 }));
    store.dispatch(goToStep('form'));

    await store.dispatch(tokenizeCard(card));

    expect(store.getState().checkout.step).toBe('form');
    expect(store.getState().checkout.tokenization.status).toBe('failed');
    expect(store.getState().checkout.tokenization.error?.code).toBe('TOKENIZATION_FAILED');
    expect(vault.get()).toBeNull();
  });

  it('clears an older token when a new attempt starts, so a failed retry leaves the vault empty', async () => {
    const { store, gateway, vault } = storeWithConfig();
    vault.set('tok_old');
    gateway.tokenizeCard.mockResolvedValue(fail({ code: 'TOKENIZATION_FAILED', status: 422 }));

    await store.dispatch(tokenizeCard(card));

    expect(vault.get()).toBeNull();
  });

  it('refreshes a config that is not loaded yet before tokenizing', async () => {
    const { store, api, gateway } = storeWithConfig();
    gateway.tokenizeCard.mockResolvedValue(ok(tokenResult, 201));
    api.getCheckoutConfig.mockResolvedValueOnce(fail({ code: 'PAYMENT_GATEWAY_UNAVAILABLE', status: 502 }));
    await store.dispatch(fetchCheckoutConfig());

    const result = await store.dispatch(tokenizeCard(card));

    expect(result.meta.requestStatus).toBe('fulfilled');
    expect(api.getCheckoutConfig).toHaveBeenCalledTimes(2);
  });

  it('turns an unexpected exception into a generic failure without echoing it', async () => {
    const { store, gateway } = storeWithConfig();
    gateway.tokenizeCard.mockRejectedValue(new Error('boom 4242424242424242'));

    await store.dispatch(tokenizeCard(card));

    expect(JSON.stringify(store.getState())).not.toContain('4242');
    expect(store.getState().checkout.tokenization.error?.code).toBe('TOKENIZATION_FAILED');
  });

  it('calls the gateway once for two simultaneous dispatches', async () => {
    const { store, gateway } = storeWithConfig();
    gateway.tokenizeCard.mockResolvedValue(ok(tokenResult, 201));

    await Promise.all([store.dispatch(tokenizeCard(card)), store.dispatch(tokenizeCard(card))]);

    expect(gateway.tokenizeCard).toHaveBeenCalledTimes(1);
  });
});
