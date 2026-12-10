import { configureStore, type ThunkAction, type UnknownAction } from '@reduxjs/toolkit';
import type { CardTokenVault } from '@/features/checkout/cardTokenVault';
import type { ApiClient } from '@/services/apiClient';
import { rootReducer, type RootState } from './rootReducer';

export type { RootState } from './rootReducer';

// Thunks get their dependencies from here, so tests inject fakes.
export type ThunkExtra = {
  api: ApiClient;
  cardTokenVault: CardTokenVault;
};

export type CreateAppStoreOptions = {
  extra: ThunkExtra;
  preloadedState?: Partial<RootState>;
};

export function createAppStore({ extra, preloadedState }: CreateAppStoreOptions) {
  return configureStore({
    reducer: rootReducer,
    preloadedState,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ thunk: { extraArgument: extra } }),
  });
}

export type AppStore = ReturnType<typeof createAppStore>;
export type AppDispatch = AppStore['dispatch'];
export type AppThunk<ReturnValue = void> = ThunkAction<ReturnValue, RootState, ThunkExtra, UnknownAction>;
