import { productFixture, quoteFixture } from '@/services/fixtures';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { goToStep, idempotencyKeyCreated, startCheckout, termAccepted } from './checkoutSlice';
import { fetchQuote } from './checkoutThunks';
import { leaveSummary } from './summaryActions';

const request = { productId: productFixture.id, quantity: 2 };

describe('fetchQuote', () => {
  it('stores the quote as the backend returned it', async () => {
    const { store, api } = createTestStore();
    api.getQuote.mockResolvedValue(ok(quoteFixture));

    await store.dispatch(fetchQuote(request));

    expect(api.getQuote).toHaveBeenCalledWith(productFixture.id, 2);
    expect(store.getState().checkout.quote).toMatchObject({ status: 'succeeded', data: quoteFixture, error: null });
  });

  it('stores INSUFFICIENT_STOCK with its details', async () => {
    const { store, api } = createTestStore();
    api.getQuote.mockResolvedValue(
      fail({ code: 'INSUFFICIENT_STOCK', status: 409, message: 'No stock', details: { availableStock: 1 } }),
    );

    await store.dispatch(fetchQuote(request));

    expect(store.getState().checkout.quote).toMatchObject({
      status: 'failed',
      data: null,
      error: { code: 'INSUFFICIENT_STOCK', details: { availableStock: 1 } },
    });
  });

  it('ignores an answer that is not for the latest request', async () => {
    const { store, api } = createTestStore();
    api.getQuote.mockReturnValue(new Promise(() => undefined));
    void store.dispatch(fetchQuote(request));

    store.dispatch(fetchQuote.fulfilled({ ...quoteFixture, totalInCents: 1 }, 'stale', request));
    store.dispatch(fetchQuote.rejected(null, 'stale', request, { code: 'X', message: 'x' }));

    expect(store.getState().checkout.quote).toMatchObject({ status: 'loading', data: null, error: null });
  });

  it('drops the previous quote when a new request starts', async () => {
    const { store, api } = createTestStore();
    api.getQuote.mockResolvedValue(ok(quoteFixture));
    await store.dispatch(fetchQuote(request));
    api.getQuote.mockReturnValue(new Promise(() => undefined));

    void store.dispatch(fetchQuote(request));

    expect(store.getState().checkout.quote.data).toBeNull();
  });
});

describe('terms and idempotency key', () => {
  it('tracks each term separately and resets them when the step changes', () => {
    const { store } = createTestStore();
    store.dispatch(termAccepted({ term: 'endUserPolicy', accepted: true }));
    expect(store.getState().checkout.acceptedTerms).toEqual({ endUserPolicy: true, personalDataAuth: false });

    store.dispatch(goToStep('form'));

    expect(store.getState().checkout.acceptedTerms).toEqual({ endUserPolicy: false, personalDataAuth: false });
  });

  it('keeps the first idempotency key', () => {
    const { store } = createTestStore();

    store.dispatch(idempotencyKeyCreated('key-1'));
    store.dispatch(idempotencyKeyCreated('key-2'));

    expect(store.getState().checkout.idempotencyKey).toBe('key-1');
  });
});

describe('leaveSummary', () => {
  it('goes back to the form and clears the token', () => {
    const { store, vault } = createTestStore();
    vault.set('tok_1');
    store.dispatch(startCheckout({ productId: productFixture.id, quantity: 1 }));
    store.dispatch(goToStep('summary'));

    store.dispatch(leaveSummary('form'));

    expect(store.getState().checkout.step).toBe('form');
    expect(vault.get()).toBeNull();
  });

  it('closes the checkout and clears the token', () => {
    const { store, vault } = createTestStore();
    vault.set('tok_1');
    store.dispatch(goToStep('summary'));

    store.dispatch(leaveSummary('idle'));

    expect(store.getState().checkout.step).toBe('idle');
    expect(vault.get()).toBeNull();
  });
});
