import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { approvedTransactionFixture, pendingTransactionFixture } from '@/services/fixtures';
import { createTestStore, ok } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { POLL_INTERVAL_MS, POLL_MAX_ATTEMPTS } from './checkoutConstants';
import { initialCheckoutState, type CheckoutState } from './checkoutSlice';
import { PaymentProgress } from './PaymentProgress';

const pendingState: CheckoutState = {
  ...initialCheckoutState,
  step: 'paying',
  idempotencyKey: 'key-1',
  transaction: { id: pendingTransactionFixture.id, status: 'PENDING' },
};

function renderProgress(checkout: Partial<CheckoutState> = {}) {
  const created = createTestStore({ preloadedState: { checkout: { ...pendingState, ...checkout } } });
  const view = renderRoutes([{ path: '/', element: <PaymentProgress /> }], { store: created.store });
  return { ...created, ...view };
}

const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('PaymentProgress', () => {
  it('resumes polling with the stored transaction id after a refresh, without a second payment', async () => {
    const { api, store } = renderProgress();
    api.getTransaction.mockResolvedValue(ok(approvedTransactionFixture));

    await advance(POLL_INTERVAL_MS);

    expect(api.getTransaction).toHaveBeenCalledWith(pendingTransactionFixture.id, expect.anything());
    expect(api.createTransaction).not.toHaveBeenCalled();
    expect(store.getState().checkout.step).toBe('result');
  });

  it('stops polling when it unmounts', async () => {
    const { api, unmount } = renderProgress();
    api.getTransaction.mockResolvedValue(ok(pendingTransactionFixture));
    await advance(POLL_INTERVAL_MS);
    expect(api.getTransaction).toHaveBeenCalledTimes(1);

    unmount();
    await advance(POLL_INTERVAL_MS * 5);

    expect(api.getTransaction).toHaveBeenCalledTimes(1);
  });

  it('shows processing with Check again when the limit is reached, and the transaction stays PENDING', async () => {
    const { api, store } = renderProgress();
    api.getTransaction.mockResolvedValue(ok(pendingTransactionFixture));

    await advance(POLL_INTERVAL_MS * (POLL_MAX_ATTEMPTS + 1));

    expect(screen.getByText('Your payment is still being processed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
    expect(store.getState().checkout.transaction?.status).toBe('PENDING');
    expect(api.getTransaction).toHaveBeenCalledTimes(POLL_MAX_ATTEMPTS);
  });

  it('polls again from attempt 1 when Check again is clicked', async () => {
    const { api, store } = renderProgress();
    api.getTransaction.mockResolvedValue(ok(pendingTransactionFixture));
    await advance(POLL_INTERVAL_MS * (POLL_MAX_ATTEMPTS + 1));
    api.getTransaction.mockClear();
    api.getTransaction.mockResolvedValue(ok(approvedTransactionFixture));

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    expect(store.getState().checkout.polling).toMatchObject({ attempts: 0, exhausted: false });
    expect(screen.getByText('Processing your payment…')).toBeInTheDocument();
    await advance(POLL_INTERVAL_MS);

    expect(api.getTransaction).toHaveBeenCalledTimes(1);
    expect(store.getState().checkout.step).toBe('result');
  });
});
