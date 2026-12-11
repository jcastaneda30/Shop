// Test helper: an ApiClient whose methods are jest mocks. Tests set the answers they need.
import type { ApiClient } from '@/services/apiClient';
import type { PaymentGatewayClient } from '@/services/paymentGatewayClient';
import type { ApiError, ApiResult } from '@/services/apiTypes';
import type { CardTokenVault } from '@/features/checkout/cardTokenVault';
import { createAppStore } from '@/app/store';
import type { RootState } from '@/app/rootReducer';

export type FakeApi = { [Method in keyof ApiClient]: jest.MockedFunction<ApiClient[Method]> };

function notConfigured<Method extends keyof ApiClient>(method: Method): FakeApi[Method] {
  // A test that forgets to configure a call fails loudly instead of hanging.
  return jest.fn(() =>
    Promise.reject(new Error(`fakeApi.${method} was called without an answer`)),
  ) as unknown as FakeApi[Method];
}

export function createFakeApi(): FakeApi {
  return {
    listProducts: notConfigured('listProducts'),
    getProduct: notConfigured('getProduct'),
    getQuote: notConfigured('getQuote'),
    getCheckoutConfig: notConfigured('getCheckoutConfig'),
    registerCustomer: notConfigured('registerCustomer'),
    getCustomer: notConfigured('getCustomer'),
    createTransaction: notConfigured('createTransaction'),
    getTransaction: notConfigured('getTransaction'),
    getTransactionDelivery: notConfigured('getTransactionDelivery'),
  };
}

export type FakePaymentGateway = { tokenizeCard: jest.MockedFunction<PaymentGatewayClient['tokenizeCard']> };

export function createFakePaymentGateway(): FakePaymentGateway {
  return {
    tokenizeCard: jest.fn(() =>
      Promise.reject(new Error('fakePaymentGateway.tokenizeCard was called without an answer')),
    ) as unknown as FakePaymentGateway['tokenizeCard'],
  };
}

export function ok<T>(data: T, status = 200): ApiResult<T> {
  return { ok: true, data, status };
}

export function fail<T>(error: Partial<ApiError> & { code: string }): ApiResult<T> {
  return { ok: false, error: { message: error.code, status: 400, ...error } };
}

export function createMemoryVault(): CardTokenVault & { token: string | null } {
  const vault = {
    token: null as string | null,
    get: () => vault.token,
    set: (token: string) => {
      vault.token = token;
    },
    clear: () => {
      vault.token = null;
    },
  };
  return vault;
}

export function createTestStore(
  options: {
    api?: FakeApi;
    vault?: CardTokenVault;
    gateway?: FakePaymentGateway;
    preloadedState?: Partial<RootState>;
  } = {},
) {
  const api = options.api ?? createFakeApi();
  const vault = options.vault ?? createMemoryVault();
  const gateway = options.gateway ?? createFakePaymentGateway();
  const store = createAppStore({
    extra: { api, cardTokenVault: vault, paymentGateway: gateway },
    preloadedState: options.preloadedState,
  });
  return { store, api, vault, gateway };
}
