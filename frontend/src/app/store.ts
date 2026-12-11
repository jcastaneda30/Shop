import { configureStore, type ThunkAction, type UnknownAction } from '@reduxjs/toolkit';
import type { CardTokenVault } from '@/features/checkout/cardTokenVault';
import type { ApiClient } from '@/services/apiClient';
import type { PaymentGatewayClient } from '@/services/paymentGatewayClient';
import { rootReducer, type RootState } from './rootReducer';

export type { RootState } from './rootReducer';

// Thunks get their dependencies from here, so tests inject fakes.
export type ThunkExtra = {
  api: ApiClient;
  cardTokenVault: CardTokenVault;
  paymentGateway: PaymentGatewayClient;
};

// RTK keeps a thunk's argument in `meta.arg`. The tokenize thunk's argument is the card, so the
// dev tools (the only place actions are recorded) get it redacted.
export function redactCardArgument<Action extends { type: string }>(action: Action): Action {
  if (!action.type.startsWith('checkout/tokenizeCard/') || !('meta' in action)) return action;
  return { ...action, meta: { ...(action.meta as object), arg: '[redacted]' } };
}

export type CreateAppStoreOptions = {
  extra: ThunkExtra;
  preloadedState?: Partial<RootState>;
};

export function createAppStore({ extra, preloadedState }: CreateAppStoreOptions) {
  return configureStore({
    reducer: rootReducer,
    preloadedState,
    devTools: { actionSanitizer: redactCardArgument },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ thunk: { extraArgument: extra } }),
  });
}

export type AppStore = ReturnType<typeof createAppStore>;
export type AppDispatch = AppStore['dispatch'];
export type AppThunk<ReturnValue = void> = ThunkAction<ReturnValue, RootState, ThunkExtra, UnknownAction>;
