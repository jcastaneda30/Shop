import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProductListPage } from '@/features/products/ProductListPage';
import { ProductPage } from '@/features/products/ProductPage';
import {
  approvedTransactionFixture,
  checkoutConfigFixture,
  customerIdFixture,
  pendingTransactionFixture,
  productFixture,
  quoteFixture,
} from '@/services/fixtures';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { emptyShippingAddress, initialCheckoutState, type CheckoutState } from './checkoutSlice';

function renderSummary(checkout: Partial<CheckoutState> = {}) {
  const created = createTestStore({
    preloadedState: {
      checkout: {
        ...initialCheckoutState,
        step: 'summary',
        productId: productFixture.id,
        quantity: 2,
        customerId: customerIdFixture,
        shippingAddress: { ...emptyShippingAddress, recipientName: 'Jane', recipientPhone: '+573001234567', addressLine1: 'Calle 1', city: 'Medellin', region: 'Antioquia' },
        idempotencyKey: 'key-1',
        config: { status: 'succeeded', data: checkoutConfigFixture, error: null, requestId: null },
        tokenization: { status: 'succeeded', error: null, card: { brand: 'VISA', lastFour: '4242' } },
        ...checkout,
      },
    },
  });
  const { api, store, vault } = created;
  vault.set('tok_secret_1');
  api.getProduct.mockResolvedValue(ok(productFixture));
  api.getQuote.mockResolvedValue(ok(quoteFixture));
  api.listProducts.mockResolvedValue(ok({ items: [], page: 1, pageSize: 12, totalItems: 0, totalPages: 0 }));
  renderRoutes(
    [
      { path: '/', element: <ProductListPage /> },
      { path: '/products/:productId', element: <ProductPage /> },
    ],
    { path: `/products/${productFixture.id}`, store },
  );
  return { api, store, vault };
}

async function acceptAndGetPay() {
  const summary = await screen.findByRole('dialog', { name: 'Payment summary' });
  await within(summary).findByText('$ 513.000');
  for (const name of ['I accept the terms and conditions', 'I authorize the processing of my personal data']) {
    await userEvent.click(within(summary).getByRole('checkbox', { name }));
  }
  return { summary, pay: within(summary).getByRole('button', { name: 'Pay' }) };
}

describe('SummaryBackdrop payment', () => {
  it('offers a retry after a 500', async () => {
    const { api } = renderSummary();
    api.createTransaction.mockResolvedValue(fail({ code: 'INTERNAL_ERROR', status: 500 }));
    const { summary, pay } = await acceptAndGetPay();

    await userEvent.click(pay);

    expect(await within(summary).findByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(within(summary).getByRole('button', { name: 'Pay' })).toBeEnabled();
  });

  it('blocks Pay and explains when a payment for this purchase is already in progress', async () => {
    const { api } = renderSummary();
    api.createTransaction.mockResolvedValue(fail({ code: 'IDEMPOTENCY_KEY_REUSED', status: 409 }));
    const { summary, pay } = await acceptAndGetPay();

    await userEvent.click(pay);

    expect(
      await within(summary).findByText('A payment for this purchase is already in progress. Please wait a moment before trying again.'),
    ).toBeInTheDocument();
    expect(within(summary).getByRole('button', { name: 'Pay' })).toBeDisabled();
    expect(within(summary).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('keeps Pay disabled without the acceptance tokens', async () => {
    renderSummary({ config: { status: 'failed', data: null, error: { code: 'X', message: 'x' }, requestId: null } });

    const { pay } = await acceptAndGetPay();

    expect(pay).toBeDisabled();
  });

  it('sends one payment on a double click and shows the progress', async () => {
    const { api, store } = renderSummary();
    api.createTransaction.mockResolvedValue(ok(pendingTransactionFixture, 201));
    const { summary, pay } = await acceptAndGetPay();

    await userEvent.dblClick(pay);

    await waitFor(() => expect(store.getState().checkout.step).toBe('paying'));
    expect(api.createTransaction).toHaveBeenCalledTimes(1);
    expect(within(summary).getByRole('status', { name: 'Processing your payment…' })).toBeInTheDocument();
    expect(within(summary).getByRole('button', { name: 'Pay' })).toBeDisabled();
    expect(within(summary).getByRole('button', { name: 'Pay' })).toHaveAttribute('aria-busy', 'true');
  });

  it('cannot be closed while paying', async () => {
    renderSummary({ step: 'paying', transaction: { id: 't1', status: 'PENDING' } });
    const summary = await screen.findByRole('dialog', { name: 'Payment summary' });

    await userEvent.keyboard('{Escape}');

    expect(summary).toBeInTheDocument();
    expect(within(summary).queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument();
    expect(within(summary).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });

  it('closes when the payment is already final', async () => {
    const { api, store } = renderSummary();
    api.createTransaction.mockResolvedValue(ok(approvedTransactionFixture, 200));
    const { pay } = await acceptAndGetPay();

    await userEvent.click(pay);

    await waitFor(() => expect(store.getState().checkout.step).toBe('result'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('offers a retry after a network error that reuses the key and the token', async () => {
    const { api } = renderSummary();
    api.createTransaction.mockResolvedValueOnce(fail({ code: 'NETWORK_ERROR', status: 0 }));
    api.createTransaction.mockResolvedValueOnce(ok(pendingTransactionFixture, 201));
    const { summary, pay } = await acceptAndGetPay();

    await userEvent.click(pay);
    await userEvent.click(await within(summary).findByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(api.createTransaction).toHaveBeenCalledTimes(2));
    expect(api.createTransaction.mock.calls[1][1]).toBe('key-1');
    expect(api.createTransaction.mock.calls[1][0].payment.cardToken).toBe('tok_secret_1');
  });

  it('shows the stock message and lets the customer change the quantity', async () => {
    const { api, store } = renderSummary();
    api.createTransaction.mockResolvedValue(fail({ code: 'INSUFFICIENT_STOCK', status: 409, details: { availableStock: 1 } }));
    const { summary, pay } = await acceptAndGetPay();

    await userEvent.click(pay);

    expect(await within(summary).findByText('Only 1 units are left')).toBeInTheDocument();
    expect(within(summary).getByRole('button', { name: 'Pay' })).toBeDisabled();
    await userEvent.click(within(summary).getByRole('button', { name: 'Change quantity' }));
    expect(store.getState().checkout.step).toBe('idle');
  });

  it('shows the message of any other error and keeps Pay disabled', async () => {
    const { api } = renderSummary();
    api.createTransaction.mockResolvedValue(fail({ code: 'VALIDATION_ERROR', status: 422, message: 'Card refused' }));
    const { summary, pay } = await acceptAndGetPay();

    await userEvent.click(pay);

    expect(await within(summary).findByText('Card refused')).toBeInTheDocument();
    expect(within(summary).getByRole('button', { name: 'Pay' })).toBeDisabled();
    await act(async () => userEvent.click(within(summary).getByRole('button', { name: 'Edit details' })));
  });
});
