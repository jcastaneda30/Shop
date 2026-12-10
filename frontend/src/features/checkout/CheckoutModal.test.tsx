import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { loadPersistedState, savePersistedState } from '@/app/persistence/persistedState';
import { ProductPage } from '@/features/products/ProductPage';
import { customerFixture, productFixture } from '@/services/fixtures';
import { createTestStore, fail, ok, type FakeApi } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import type { AppStore } from '@/app/store';

function renderCheckout(options: { api?: FakeApi; store?: AppStore } = {}) {
  const created = createTestStore({ api: options.api });
  const store = options.store ?? created.store;
  const api = options.api ?? created.api;
  api.getProduct.mockResolvedValue(ok(productFixture));
  api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));
  const rendered = renderRoutes([{ path: '/products/:productId', element: <ProductPage /> }], {
    path: `/products/${productFixture.id}`,
    store,
  });
  return { ...rendered, api, store };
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

  it('registers the customer once with the trimmed values and clears the card', async () => {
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
    expect(screen.getByRole('textbox', { name: 'Card number' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Expiration (MM/YY)' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'CVC' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Name on the card' })).toHaveValue('');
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
});
