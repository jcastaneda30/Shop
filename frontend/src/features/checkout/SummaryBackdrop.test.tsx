import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProductListPage } from '@/features/products/ProductListPage';
import { ProductPage } from '@/features/products/ProductPage';
import { checkoutConfigFixture, productFixture, quoteFixture } from '@/services/fixtures';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { goToStep, initialCheckoutState } from './checkoutSlice';

function renderSummary(options: { idempotencyKey?: string | null } = {}) {
  const created = createTestStore({
    preloadedState: {
      checkout: {
        ...initialCheckoutState,
        step: 'summary',
        productId: productFixture.id,
        quantity: 2,
        idempotencyKey: options.idempotencyKey ?? null,
        config: { status: 'succeeded', data: checkoutConfigFixture, error: null, requestId: null },
        tokenization: { status: 'succeeded', error: null, card: { brand: 'VISA', lastFour: '4242' } },
      },
    },
  });
  const { api, store, vault } = created;
  vault.set('tok_secret_1');
  api.getProduct.mockResolvedValue(ok(productFixture));
  api.getQuote.mockResolvedValue(ok(quoteFixture));
  api.listProducts.mockResolvedValue(ok({ items: [], page: 1, pageSize: 12, totalItems: 0, totalPages: 0 }));
  const rendered = renderRoutes(
    [
      { path: '/', element: <ProductListPage /> },
      { path: '/products/:productId', element: <ProductPage /> },
    ],
    { path: `/products/${productFixture.id}`, store },
  );
  return { ...rendered, api, store, vault };
}

const dialog = () => screen.findByRole('dialog', { name: 'Payment summary' });

describe('SummaryBackdrop', () => {
  it('shows the backend amounts exactly, the card and the product context', async () => {
    renderSummary();

    const summary = await dialog();
    await within(summary).findByText('$ 500.000');
    expect(within(summary).getByText('$ 3.000')).toBeInTheDocument();
    expect(within(summary).getByText('$ 10.000')).toBeInTheDocument();
    expect(within(summary).getByText('$ 513.000')).toBeInTheDocument();
    expect(within(summary).getByText('VISA •••• 4242')).toBeInTheDocument();
    expect(within(summary).getByText(/2 units/)).toBeInTheDocument();
    expect(document.body).toHaveTextContent(productFixture.name);
  });

  it('shows the backend total even when it is not the sum of the rows', async () => {
    const { api } = renderSummary();
    api.getQuote.mockResolvedValue(ok({ ...quoteFixture, totalInCents: 99900000 }));

    const summary = await dialog();

    expect(await within(summary).findByText('$ 999.000')).toBeInTheDocument();
    expect(within(summary).queryByText('$ 513.000')).not.toBeInTheDocument();
  });

  it('asks for the quote of the chosen product and quantity', async () => {
    const { api } = renderSummary();

    await dialog();

    await waitFor(() => expect(api.getQuote).toHaveBeenCalledWith(productFixture.id, 2));
  });

  it('keeps Pay disabled until both terms are accepted and the quote is loaded', async () => {
    renderSummary();
    const summary = await dialog();
    await within(summary).findByText('$ 513.000');
    const pay = within(summary).getByRole('button', { name: 'Pay' });
    expect(pay).toBeDisabled();

    await userEvent.click(within(summary).getByRole('checkbox', { name: 'I accept the terms and conditions' }));
    expect(pay).toBeDisabled();
    await userEvent.click(
      within(summary).getByRole('checkbox', { name: 'I authorize the processing of my personal data' }),
    );

    expect(pay).toBeEnabled();
  });

  it('keeps Pay disabled while the quote is loading', async () => {
    const { api } = renderSummary();
    api.getQuote.mockReturnValue(new Promise(() => undefined));
    const summary = await dialog();

    await userEvent.click(within(summary).getByRole('checkbox', { name: 'I accept the terms and conditions' }));
    await userEvent.click(
      within(summary).getByRole('checkbox', { name: 'I authorize the processing of my personal data' }),
    );

    expect(within(summary).getByRole('button', { name: 'Pay' })).toBeDisabled();
  });

  it('links each term to its permalink in a new tab', async () => {
    renderSummary();
    const summary = await dialog();

    const policy = within(summary).getByRole('link', { name: /terms and conditions/ });
    const data = within(summary).getByRole('link', { name: /personal data/ });

    expect(policy).toHaveAttribute('href', checkoutConfigFixture.acceptance.endUserPolicy.permalink);
    expect(data).toHaveAttribute('href', checkoutConfigFixture.acceptance.personalDataAuth.permalink);
    for (const link of [policy, data]) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  it('creates the idempotency key once and keeps it', async () => {
    const { store } = renderSummary();
    await dialog();

    await waitFor(() => expect(store.getState().checkout.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/));
    const key = store.getState().checkout.idempotencyKey;
    await userEvent.click(
      within(await dialog()).getByRole('checkbox', { name: 'I accept the terms and conditions' }),
    );

    expect(store.getState().checkout.idempotencyKey).toBe(key);
  });

  it('keeps an idempotency key that already exists', async () => {
    const { store } = renderSummary({ idempotencyKey: 'existing-key' });
    await dialog();

    expect(store.getState().checkout.idempotencyKey).toBe('existing-key');
  });

  it('reports insufficient stock before paying and lets the customer change the quantity', async () => {
    const { api, store, vault } = renderSummary();
    api.getQuote.mockResolvedValue(
      fail({ code: 'INSUFFICIENT_STOCK', status: 409, details: { availableStock: 1 } }),
    );
    const summary = await dialog();

    expect(await within(summary).findByText('Only 1 units are left')).toBeInTheDocument();
    expect(within(summary).getByRole('button', { name: 'Pay' })).toBeDisabled();
    api.getProduct.mockClear();
    await userEvent.click(within(summary).getByRole('button', { name: 'Change quantity' }));

    expect(store.getState().checkout.step).toBe('idle');
    expect(vault.get()).toBeNull();
    await waitFor(() => expect(api.getProduct).toHaveBeenCalledWith(productFixture.id, expect.anything()));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('goes back to the list when the product is gone', async () => {
    const { api, store, vault, router } = renderSummary();
    api.getQuote.mockResolvedValue(fail({ code: 'PRODUCT_NOT_FOUND', status: 404 }));

    await dialog();

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(store.getState().checkout.step).toBe('idle');
    expect(vault.get()).toBeNull();
  });

  it('does not show an old product-gone error when the summary opens again', async () => {
    const { api, store, router } = renderSummary();
    api.getQuote.mockResolvedValueOnce(fail({ code: 'PRODUCT_NOT_FOUND', status: 404 }));
    await dialog();
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    api.getQuote.mockResolvedValue(ok(quoteFixture));

    await router.navigate(`/products/${productFixture.id}`);
    act(() => {
      store.dispatch(goToStep('summary'));
    });

    const summary = await dialog();
    expect(await within(summary).findByText('$ 513.000')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/products/${productFixture.id}`);
    expect(store.getState().checkout.step).toBe('summary');
  });

  it('shows a retry for other quote errors', async () => {
    const { api } = renderSummary();
    api.getQuote.mockResolvedValueOnce(fail({ code: 'NETWORK_ERROR', status: 0 })).mockResolvedValue(ok(quoteFixture));
    const summary = await dialog();

    expect(await within(summary).findByText('We could not load the summary.')).toBeInTheDocument();
    await userEvent.click(within(summary).getByRole('button', { name: 'Try again' }));

    expect(await within(summary).findByText('$ 513.000')).toBeInTheDocument();
  });

  it('"Edit details" goes back to the form and clears the token', async () => {
    const { store, vault } = renderSummary();
    const summary = await dialog();

    await userEvent.click(within(summary).getByRole('button', { name: 'Edit details' }));

    expect(store.getState().checkout.step).toBe('form');
    expect(vault.get()).toBeNull();
  });

  it('closing the backdrop clears the token and leaves the checkout', async () => {
    const { store, vault } = renderSummary();
    await dialog();

    await userEvent.keyboard('{Escape}');

    expect(store.getState().checkout.step).toBe('idle');
    expect(vault.get()).toBeNull();
  });

  it('is not shown on other steps', async () => {
    const { store } = renderSummary();
    await dialog();
    store.dispatch({ type: 'checkout/goToStep', payload: 'idle' });

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

