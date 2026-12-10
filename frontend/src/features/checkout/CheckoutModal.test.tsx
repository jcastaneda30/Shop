import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { loadPersistedState, recoverFromRefresh, savePersistedState } from '@/app/persistence/persistedState';
import { goToStep, startCheckout } from './checkoutSlice';
import { ProductPage } from '@/features/products/ProductPage';
import { checkoutConfigFixture, customerFixture, productFixture } from '@/services/fixtures';
import { createTestStore, fail, ok, type FakeApi, type FakePaymentGateway } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import type { AppStore } from '@/app/store';

const tokenResult = { token: 'tok_secret_1', brand: 'VISA', lastFour: '4242' };

function renderCheckout(options: { api?: FakeApi; store?: AppStore; gateway?: FakePaymentGateway } = {}) {
  const created = createTestStore({ api: options.api, gateway: options.gateway });
  const store = options.store ?? created.store;
  const api = options.api ?? created.api;
  const { gateway, vault } = created;
  api.getProduct.mockResolvedValue(ok(productFixture));
  api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));
  api.getCheckoutConfig.mockResolvedValue(ok(checkoutConfigFixture));
  gateway.tokenizeCard.mockResolvedValue(ok(tokenResult, 201));
  const rendered = renderRoutes([{ path: '/products/:productId', element: <ProductPage /> }], {
    path: `/products/${productFixture.id}`,
    store,
  });
  return { ...rendered, api, store, gateway, vault };
}

async function openModal() {
  await userEvent.click(await screen.findByRole('button', { name: 'Pay with credit card' }));
  return screen.getByRole('dialog', { name: 'Checkout' });
}

async function fillCustomerAndShipping() {
  await userEvent.type(screen.getByRole('textbox', { name: 'Full name' }), '  Jane Doe ');
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'jane@example.com ');
  await userEvent.type(screen.getByRole('textbox', { name: 'Phone' }), '+573001234567');
  await userEvent.click(screen.getByRole('button', { name: 'Same as customer' }));
  await userEvent.type(screen.getByRole('textbox', { name: 'Address' }), 'Calle 123 # 45-67');
  await userEvent.type(screen.getByRole('textbox', { name: 'City' }), 'Medellín');
  await userEvent.type(screen.getByRole('textbox', { name: 'Department' }), 'Antioquia');
}

async function fillCard(number = '4242424242424242') {
  await userEvent.type(screen.getByRole('textbox', { name: 'Card number' }), number);
  await userEvent.type(screen.getByRole('textbox', { name: 'Expiration (MM/YY)' }), '1229');
  await userEvent.type(screen.getByRole('textbox', { name: 'CVC' }), '123');
  await userEvent.type(screen.getByRole('textbox', { name: 'Name on the card' }), 'Jane Doe');
}

const submit = () => userEvent.click(screen.getByRole('button', { name: 'Continue' }));

describe('CheckoutModal', () => {
  it('opens on "Pay with credit card" with the three sections', async () => {
    renderCheckout();

    const dialog = await openModal();

    expect(within(dialog).getByRole('group', { name: 'Customer' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'Delivery' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'Credit card' })).toBeInTheDocument();
    expect(within(dialog).getByText('Wireless Headphones · 1 unit')).toBeInTheDocument();
  });

  it('closes back to the product page and keeps the customer data', async () => {
    const { store } = renderCheckout();
    await openModal();
    await userEvent.type(screen.getByRole('textbox', { name: 'Full name' }), 'Jane Doe');

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(store.getState().checkout.step).toBe('idle');
    await openModal();
    expect(screen.getByRole('textbox', { name: 'Full name' })).toHaveValue('Jane Doe');
  });

  it('shows every invalid field on submit and focuses the first one', async () => {
    const { api } = renderCheckout();
    await openModal();

    await submit();

    expect(screen.getByRole('textbox', { name: 'Full name' })).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Full name' })).toHaveAccessibleDescription('Enter 3 to 120 characters');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAccessibleDescription('Enter a valid email');
    expect(screen.getByRole('textbox', { name: 'Address' })).toHaveAccessibleDescription('Enter 5 to 200 characters');
    expect(screen.getByRole('textbox', { name: 'Card number' })).toHaveAccessibleDescription('Enter the card number');
    expect(screen.getByRole('textbox', { name: 'CVC' })).toHaveAccessibleDescription('Enter the 3-digit security code');
    expect(api.registerCustomer).not.toHaveBeenCalled();
  });

  it('shows a field error on blur, not before', async () => {
    renderCheckout();
    await openModal();
    const email = screen.getByRole('textbox', { name: 'Email' });

    await userEvent.type(email, 'jane');
    expect(email).not.toHaveAccessibleDescription();
    await userEvent.tab();

    expect(email).toHaveAccessibleDescription('Enter a valid email');
  });

  it('rejects a card brand other than VISA and MasterCard', async () => {
    renderCheckout();
    await openModal();
    await fillCustomerAndShipping();
    await fillCard('378282246310005');

    await submit();

    expect(screen.getByRole('textbox', { name: 'Card number' })).toHaveAccessibleDescription(
      'Only VISA and MasterCard are accepted',
    );
    expect(screen.getByRole('textbox', { name: 'Card number' })).toHaveFocus();
  });

  it('registers the customer once with the trimmed values and no card field', async () => {
    const { api, store } = renderCheckout();
    await openModal();
    await fillCustomerAndShipping();
    await fillCard();

    await submit();

    await waitFor(() => expect(store.getState().checkout.customerId).toBe(customerFixture.id));
    expect(api.registerCustomer).toHaveBeenCalledTimes(1);
    expect(api.registerCustomer).toHaveBeenCalledWith({
      fullName: 'Jane Doe',
      email: 'jane@example.com',
      phone: '+573001234567',
    });
    expect(JSON.stringify(api.registerCustomer.mock.calls)).not.toMatch(/4242|cvc|number|holder|expiry/);
  });

  it('sends one request on a double click', async () => {
    const { api } = renderCheckout();
    let resolve: (value: ReturnType<typeof ok<typeof customerFixture>>) => void = () => undefined;
    await openModal();
    api.registerCustomer.mockReturnValue(new Promise((done) => (resolve = done)));
    await fillCustomerAndShipping();
    await fillCard();

    await userEvent.dblClick(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    resolve(ok(customerFixture));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled());
    expect(api.registerCustomer).toHaveBeenCalledTimes(1);
  });

  it('shows the fields the backend rejected', async () => {
    const { api } = renderCheckout();
    await openModal();
    api.registerCustomer.mockResolvedValue(
      fail({ code: 'VALIDATION_ERROR', status: 400, details: { fields: ['email'] } }),
    );
    await fillCustomerAndShipping();
    await fillCard();

    await submit();

    expect(await screen.findByText('Check this value')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAccessibleDescription('Check this value');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Card number' })).toHaveValue('4242 4242 4242 4242');
  });

  it('shows a retry message for other errors', async () => {
    const { api } = renderCheckout();
    await openModal();
    api.registerCustomer.mockResolvedValue(fail({ code: 'NETWORK_ERROR', status: 0 }));
    await fillCustomerAndShipping();
    await fillCard();

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not save your details. Please try again.');
  });

  it('keeps the customer and delivery data after a refresh, but never the card', async () => {
    const { store, unmount } = renderCheckout();
    await openModal();
    await fillCustomerAndShipping();
    await userEvent.type(screen.getByRole('textbox', { name: 'Card number' }), '4242424242424242');
    const storage = new Map<string, string>();
    const fakeStorage = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => void storage.set(key, value) };
    savePersistedState(fakeStorage, store.getState());
    expect([...storage.values()].join()).not.toContain('4242');

    const refreshed = createTestStore({ preloadedState: loadPersistedState(fakeStorage) });
    unmount();
    renderCheckout({ store: refreshed.store, api: refreshed.api });

    const dialog = await screen.findByRole('dialog', { name: 'Checkout' });
    expect(within(dialog).getByRole('textbox', { name: 'Full name' })).toHaveValue('  Jane Doe ');
    expect(within(dialog).getByRole('textbox', { name: 'Recipient name' })).toHaveValue('  Jane Doe ');
    expect(within(dialog).getByRole('textbox', { name: 'City' })).toHaveValue('Medellín');
    expect(within(dialog).getByRole('textbox', { name: 'Card number' })).toHaveValue('');
  });

  describe('tokenization', () => {
    it('tokenizes the card, keeps the token only in the vault and moves to the summary', async () => {
      const { gateway, store, vault } = renderCheckout();
      await openModal();
      await fillCustomerAndShipping();
      await fillCard();

      await submit();

      await waitFor(() => expect(store.getState().checkout.step).toBe('summary'));
      expect(gateway.tokenizeCard).toHaveBeenCalledWith(
        { number: '4242 4242 4242 4242', expiry: '12/29', cvc: '123', holder: 'Jane Doe' },
        checkoutConfigFixture.publicKey,
        checkoutConfigFixture.publicKey,
        checkoutConfigFixture.tokenizationKey,
      expect(vault.get()).toBe('tok_secret_1');
      expect(screen.queryByRole('dialog', { name: 'Checkout' })).not.toBeInTheDocument();
      expect(JSON.stringify(store.getState())).not.toContain('tok_secret_1');
    });

    it('keeps Continue disabled until the config loaded, then tokenizes', async () => {
      const { api, gateway, store } = renderCheckout();
      let finish: (value: Awaited<ReturnType<FakeApi['getCheckoutConfig']>>) => void = () => undefined;
      api.getCheckoutConfig.mockReturnValue(new Promise((done) => (finish = done)));
      await openModal();
      await fillCustomerAndShipping();
      await fillCard();

      expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
      await submit();
      expect(gateway.tokenizeCard).not.toHaveBeenCalled();
      finish(ok(checkoutConfigFixture));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled());
      await submit();

      await waitFor(() => expect(store.getState().checkout.step).toBe('summary'));
      expect(gateway.tokenizeCard).toHaveBeenCalledTimes(1);
    });

    it('lets the customer retry when the config failed to load', async () => {
      const { api, store } = renderCheckout();
      api.getCheckoutConfig
        .mockResolvedValueOnce(fail({ code: 'PAYMENT_GATEWAY_UNAVAILABLE', status: 502 }))
        .mockResolvedValue(ok(checkoutConfigFixture));
      await openModal();
      await fillCustomerAndShipping();
      await fillCard();

      expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
      await submit();

      await waitFor(() => expect(store.getState().checkout.step).toBe('summary'));
      expect(api.getCheckoutConfig).toHaveBeenCalledTimes(2);
    });

    it('fetches the config again each time the modal opens', async () => {
      const { api, store } = renderCheckout();
      await openModal();
      await waitFor(() => expect(api.getCheckoutConfig).toHaveBeenCalledTimes(1));
      store.dispatch(goToStep('idle'));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Checkout' })).not.toBeInTheDocument());

      store.dispatch(goToStep('form'));

      await waitFor(() => expect(api.getCheckoutConfig).toHaveBeenCalledTimes(2));
    });

    it('never persists a card field or the token', async () => {
      const { store } = renderCheckout();
      await openModal();
      await fillCustomerAndShipping();
      await fillCard();
      await submit();
      await waitFor(() => expect(store.getState().checkout.step).toBe('summary'));
      const storage = new Map<string, string>();
      savePersistedState({ setItem: (key, value) => void storage.set(key, value) }, store.getState());

      const persisted = [...storage.values()].join();

      expect(persisted).toContain('"step":"summary"');
      expect(persisted).not.toMatch(/tok_secret_1|4242|"cvc"|"holder"|"number"|"expiry"|VISA/);
    });

    it('keeps the button disabled and calls the gateway once on a double click while pending', async () => {
      const { gateway } = renderCheckout();
      let finish: (value: Awaited<ReturnType<FakePaymentGateway['tokenizeCard']>>) => void = () => undefined;
      gateway.tokenizeCard.mockReturnValue(new Promise((done) => (finish = done)));
      await openModal();
      await fillCustomerAndShipping();
      await fillCard();

      await userEvent.dblClick(screen.getByRole('button', { name: 'Continue' }));
      await waitFor(() => expect(gateway.tokenizeCard).toHaveBeenCalledTimes(1));
      await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

      expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
      finish(ok(tokenResult, 201));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Checkout' })).not.toBeInTheDocument());
      expect(gateway.tokenizeCard).toHaveBeenCalledTimes(1);
    });

    it('does not register the customer again when the card is retried', async () => {
      const { api, gateway, store } = renderCheckout();
      gateway.tokenizeCard.mockResolvedValueOnce(fail({ code: 'TOKENIZATION_FAILED', status: 422 }));
      await openModal();
      await fillCustomerAndShipping();
      await fillCard();
      await submit();
      expect(await screen.findByRole('alert')).toHaveTextContent('We could not verify your card.');
      await fillCard('5555555555554444');

      await submit();

      await waitFor(() => expect(store.getState().checkout.step).toBe('summary'));
      expect(api.registerCustomer).toHaveBeenCalledTimes(1);
      expect(gateway.tokenizeCard).toHaveBeenCalledTimes(2);
    });

    it('asks for the card again after a refresh on the summary step', async () => {
      const { store, unmount } = renderCheckout();
      store.dispatch(startCheckout({ productId: productFixture.id, quantity: 1 }));
      store.dispatch(goToStep('summary'));
      const storage = new Map<string, string>();
      const fakeStorage = {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => void storage.set(key, value),
      };
      savePersistedState(fakeStorage, store.getState());
      unmount();

      const refreshed = createTestStore({ preloadedState: recoverFromRefresh(loadPersistedState(fakeStorage)) });
      renderCheckout({ store: refreshed.store, api: refreshed.api });

      const dialog = await screen.findByRole('dialog', { name: 'Checkout' });
      expect(within(dialog).getByText('For your security, please enter your card again.')).toBeInTheDocument();
      expect(within(dialog).getByRole('textbox', { name: 'Card number' })).toHaveValue('');
    });
  });
});
