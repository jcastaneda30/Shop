import { createAppStore, type ThunkExtra } from './store';
import type { AppThunk } from './store';
import type { ApiClient } from '@/services/apiClient';

function fakeExtra(): ThunkExtra {
  return {
    api: {} as ApiClient,
    cardTokenVault: { get: () => null, set: () => undefined, clear: () => undefined },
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
