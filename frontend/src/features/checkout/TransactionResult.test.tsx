import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  approvedTransactionFixture,
  customerIdFixture,
  declinedTransactionFixture,
  pendingTransactionFixture,
  productFixture,
} from '@/services/fixtures';
import type { Transaction } from '@/services/apiTypes';
import { ProductPage } from '@/features/products/ProductPage';
import { createTestStore, ok } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { emptyShippingAddress, initialCheckoutState, type CheckoutState } from './checkoutSlice';
import { RESULT_COUNTDOWN_SECONDS, TransactionResult } from './TransactionResult';

const customer = { fullName: 'Jane Doe', email: 'jane@example.com', phone: '+573001234567' };

const shippingAddress = {
  ...emptyShippingAddress,
  recipientName: 'Jane Doe',
  recipientPhone: '+573001234567',
  addressLine1: 'Calle 123 # 45-67',
  city: 'Medellín',
  region: 'Antioquia',
};

function checkoutWith(result: Transaction, overrides: Partial<CheckoutState> = {}): CheckoutState {
  return {
    ...initialCheckoutState,
    step: 'result',
    productId: productFixture.id,
    quantity: 1,
    customerId: customerIdFixture,
    customer,
    shippingAddress,
    transaction: { id: result.id, status: result.status },
    result,
    idempotencyKey: null,
    ...overrides,
  };
}

function renderResult(result: Transaction, overrides: Partial<CheckoutState> = {}) {
  const created = createTestStore({ preloadedState: { checkout: checkoutWith(result, overrides) } });
  created.api.getProduct.mockResolvedValue(ok(productFixture));
  const view = renderRoutes([{ path: '/', element: <TransactionResult /> }], { store: created.store });
  return { ...created, ...view };
}

describe('TransactionResult', () => {
  it('shows approval, reference, total and delivery city for APPROVED', () => {
    renderResult(approvedTransactionFixture);

    expect(screen.getByRole('heading', { name: 'Payment approved' })).toBeInTheDocument();
    expect(screen.getByText(/SHOP-20261210-0001/)).toBeInTheDocument();
    expect(screen.getByText(/\$ 513\.000/)).toBeInTheDocument();
    expect(screen.getByText('Your order will be delivered to Medellín')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('shows the gateway status message for DECLINED', () => {
    renderResult(declinedTransactionFixture);

    expect(screen.getByRole('heading', { name: 'Payment declined' })).toBeInTheDocument();
    expect(screen.getByText('Insufficient funds')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it.each(['ERROR', 'VOIDED'] as const)('shows a generic failure for %s', (status) => {
    renderResult({ ...pendingTransactionFixture, status, finalizedAt: '2026-12-10T15:04:15.000Z' });

    expect(screen.getByRole('heading', { name: 'We could not process your payment' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('goes back to the product and drops the completed purchase, keeping the customer', async () => {
    const { store } = renderResult(approvedTransactionFixture);

    await userEvent.click(screen.getByRole('button', { name: 'Back to product' }));

    const { checkout } = store.getState();
    expect(checkout.step).toBe('idle');
    expect(checkout.transaction).toBeNull();
    expect(checkout.result).toBeNull();
    expect(checkout.idempotencyKey).toBeNull();
    expect(checkout.customerId).toBe(customerIdFixture);
    expect(checkout.customer).toEqual(customer);
    expect(checkout.shippingAddress).toEqual(shippingAddress);
  });

  it('starts a new checkout with the customer data kept on Try again', async () => {
    const { store } = renderResult(declinedTransactionFixture);

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    const { checkout } = store.getState();
    expect(checkout.step).toBe('form');
    expect(checkout.transaction).toBeNull();
    expect(checkout.result).toBeNull();
    expect(checkout.idempotencyKey).toBeNull();
    expect(checkout.customer).toEqual(customer);
    expect(checkout.shippingAddress).toEqual(shippingAddress);
  });
});

describe('TransactionResult countdown', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

  it('returns to the product by itself after the countdown', async () => {
    const { store, api } = renderResult(approvedTransactionFixture);

    expect(
      screen.getByText(`Returning to the product in ${RESULT_COUNTDOWN_SECONDS} seconds`),
    ).toBeInTheDocument();

    await advance(1000);
    expect(screen.getByText('Returning to the product in 7 seconds')).toBeInTheDocument();
    for (let tick = 1; tick < RESULT_COUNTDOWN_SECONDS; tick += 1) {
      await advance(1000);
    }

    expect(store.getState().checkout.step).toBe('idle');
    expect(api.getProduct).toHaveBeenCalled();
  });

  it('cancels the countdown on any interaction', async () => {
    const { store } = renderResult(approvedTransactionFixture);

    fireEvent.keyDown(window, { key: 'Escape' });
    await advance(RESULT_COUNTDOWN_SECONDS * 1000 + 1000);

    expect(store.getState().checkout.step).toBe('result');
  });
});

describe('back to the product page', () => {
  it('reloads the product so the stock shown is updated', async () => {
    const { store, api } = createTestStore({ preloadedState: { checkout: checkoutWith(approvedTransactionFixture) } });
    api.getProduct.mockResolvedValueOnce(ok(productFixture));
    api.getProduct.mockResolvedValueOnce(ok({ ...productFixture, stock: 9 }));

    renderRoutes([{ path: '/products/:productId', element: <ProductPage /> }], {
      path: `/products/${productFixture.id}`,
      store,
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Back to product' }));

    expect(await screen.findByText('9 units in stock')).toBeInTheDocument();
    expect(api.getProduct).toHaveBeenCalledTimes(2);
  });
});
