import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { POLL_INTERVAL_MS } from '@/features/checkout/checkoutConstants';
import {
  approvedTransactionFixture,
  checkoutConfigFixture,
  customerFixture,
  pendingTransactionFixture,
  productFixture,
  productPageFixture,
  quoteFixture,
} from '@/services/fixtures';
import { createTestStore, ok } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { routes } from './router';

const tokenResult = { token: 'tok_flow_1', brand: 'VISA', lastFour: '4242' };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('checkout flow', () => {
  it('goes from the list to a paid purchase and back to the product with the stock refreshed', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { store, api, gateway, vault } = createTestStore();
    api.listProducts.mockResolvedValue(ok(productPageFixture));
    api.getProduct
      .mockResolvedValueOnce(ok(productFixture))
      .mockResolvedValue(ok({ ...productFixture, stock: productFixture.stock - 1 }));
    api.getCheckoutConfig.mockResolvedValue(ok(checkoutConfigFixture));
    api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));
    api.getQuote.mockResolvedValue(ok(quoteFixture));
    api.createTransaction.mockResolvedValue(ok(pendingTransactionFixture, 201));
    api.getTransaction.mockResolvedValue(ok(approvedTransactionFixture));
    gateway.tokenizeCard.mockResolvedValue(ok(tokenResult, 201));

    const { router } = renderRoutes(routes, { path: '/', store });

    // 0. Product list → 1. product page
    await user.click(await screen.findByRole('link', { name: new RegExp(productFixture.name) }));
    expect(router.state.location.pathname).toBe(`/products/${productFixture.id}`);
    expect(await screen.findByText(`${productFixture.stock} units in stock`)).toBeInTheDocument();

    // 2. Card and delivery modal
    await user.click(screen.getByRole('button', { name: 'Pay with credit card' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Full name' }), 'Jane Doe');
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'jane@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Phone' }), '+573001234567');
    await user.click(within(dialog).getByRole('button', { name: 'Same as customer' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Address' }), 'Calle 123 # 45-67');
    await user.type(within(dialog).getByRole('textbox', { name: 'City' }), 'Medellín');
    await user.type(within(dialog).getByRole('textbox', { name: 'Department' }), 'Antioquia');
    await user.type(within(dialog).getByRole('textbox', { name: 'Card number' }), '4242424242424242');
    await user.type(within(dialog).getByRole('textbox', { name: 'Expiration (MM/YY)' }), '1229');
    await user.type(within(dialog).getByRole('textbox', { name: 'CVC' }), '123');
    await user.type(within(dialog).getByRole('textbox', { name: 'Name on the card' }), 'Jane Doe');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));

    // 3. Summary in the backdrop: accept both terms, then pay
    for (const checkbox of await screen.findAllByRole('checkbox')) await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: 'Pay' }));

    expect(api.createTransaction).toHaveBeenCalledTimes(1);
    const [body] = api.createTransaction.mock.calls[0];
    expect(JSON.stringify(body)).toContain(tokenResult.token);
    expect(JSON.stringify(body)).not.toMatch(/4242424242424242|"cvc"|InCents/i);
    expect(vault.get()).toBeNull();

    // Paying → polling → 4. final status
    expect(await screen.findByText('Processing your payment…')).toBeInTheDocument();
    await act(() => jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
    expect(await screen.findByRole('heading', { name: 'Payment approved' })).toBeInTheDocument();

    // 5. Back to the product page with the stock updated
    await user.click(screen.getByRole('button', { name: 'Back to product' }));
    expect(await screen.findByText(`${productFixture.stock - 1} units in stock`)).toBeInTheDocument();
    expect(api.createTransaction).toHaveBeenCalledTimes(1);
  });
});
