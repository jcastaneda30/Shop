import { createAppStore, redactCardArgument, type ThunkExtra } from './store';
import type { AppThunk } from './store';
import type { ApiClient } from '@/services/apiClient';

function fakeExtra(): ThunkExtra {
  return {
    api: {} as ApiClient,
    cardTokenVault: { get: () => null, set: () => undefined, clear: () => undefined },
    paymentGateway: { tokenizeCard: jest.fn() },
  };
}

describe('createAppStore', () => {
  it('starts with the initial checkout state', () => {
    const store = createAppStore({ extra: fakeExtra() });

    expect(store.getState().checkout.step).toBe('idle');
  });

  it('injects the api and the card token vault into thunks', () => {
    const extra = fakeExtra();
    const store = createAppStore({ extra });
    const readExtra: AppThunk<ThunkExtra> = (_dispatch, _getState, injected) => injected;

    expect(store.dispatch(readExtra)).toBe(extra);
  });

  it('uses the preloaded state', () => {
    const store = createAppStore({
      extra: fakeExtra(),
      preloadedState: {
        checkout: { ...createAppStore({ extra: fakeExtra() }).getState().checkout, step: 'form' },
      },
    });

    expect(store.getState().checkout.step).toBe('form');
  });
});

describe('redactCardArgument', () => {
  it('hides the card argument of the tokenize thunk actions', () => {
    const action = { type: 'checkout/tokenizeCard/pending', meta: { arg: { number: '4242' }, requestId: 'r1' } };

    expect(redactCardArgument(action)).toEqual({
      type: 'checkout/tokenizeCard/pending',
      meta: { arg: '[redacted]', requestId: 'r1' },
    });
    expect(JSON.stringify(redactCardArgument(action))).not.toContain('4242');
  });

  it('leaves other actions untouched', () => {
    const other = { type: 'checkout/registerCustomer/pending', meta: { arg: undefined } };
    const noMeta = { type: 'checkout/tokenizeCard/x' };

    expect(redactCardArgument(other)).toBe(other);
    expect(redactCardArgument(noMeta)).toBe(noMeta);
  });
});
