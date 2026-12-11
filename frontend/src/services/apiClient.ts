import {
  isApiErrorBody,
  isCheckoutConfig,
  isCustomer,
  isDelivery,
  isProduct,
  isProductPage,
  isQuote,
  isTransaction,
} from './apiGuards';
import type {
  ApiResult,
  CheckoutConfig,
  CreateTransactionInput,
  Customer,
  CustomerInput,
  Delivery,
  Product,
  ProductPage,
  Quote,
  Transaction,
} from './apiTypes';

export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export type RequestOptions = { signal?: AbortSignal };

export type ListProductsQuery = { page: number; search: string };

export type ApiClient = {
  listProducts(query: ListProductsQuery, options?: RequestOptions): Promise<ApiResult<ProductPage>>;
  getProduct(productId: string, options?: RequestOptions): Promise<ApiResult<Product>>;
  getQuote(productId: string, quantity: number, options?: RequestOptions): Promise<ApiResult<Quote>>;
  getCheckoutConfig(options?: RequestOptions): Promise<ApiResult<CheckoutConfig>>;
  registerCustomer(input: CustomerInput, options?: RequestOptions): Promise<ApiResult<Customer>>;
  getCustomer(customerId: string, options?: RequestOptions): Promise<ApiResult<Customer>>;
  createTransaction(
    input: CreateTransactionInput,
    idempotencyKey: string,
    options?: RequestOptions,
  ): Promise<ApiResult<Transaction>>;
  getTransaction(transactionId: string, options?: RequestOptions): Promise<ApiResult<Transaction>>;
  getTransactionDelivery(transactionId: string, options?: RequestOptions): Promise<ApiResult<Delivery>>;
};

type Guard<T> = (value: unknown) => value is T;

type Request = {
  path: string;
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export function createApiClient(baseUrl: string, fetchImpl: FetchImpl): ApiClient {
  const root = baseUrl.replace(/\/+$/, '');

  async function send<T>(request: Request, guard: Guard<T>): Promise<ApiResult<T>> {
    const headers: Record<string, string> = { Accept: 'application/json', ...request.headers };
    if (request.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    let response: Response;
    try {
      response = await fetchImpl(`${root}${request.path}`, {
        method: request.method ?? 'GET',
        headers,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: request.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        return { ok: false, error: { code: 'ABORTED', message: 'The request was cancelled.', status: 0 } };
      }
      return { ok: false, error: { code: 'NETWORK_ERROR', message: 'Could not reach the server.', status: 0 } };
    }

    const body = await readJson(response);

    if (!response.ok) {
      if (isApiErrorBody(body)) {
        return {
          ok: false,
          error: {
            code: body.code,
            message: body.message,
            status: response.status,
            ...(body.details ? { details: body.details } : {}),
          },
        };
      }
      return {
        ok: false,
        error: {
          code: 'HTTP_ERROR',
          message: `The server answered with status ${response.status}.`,
          status: response.status,
        },
      };
    }

    if (!guard(body)) {
      return {
        ok: false,
        error: {
          code: 'INVALID_RESPONSE',
          message: 'The server sent an unexpected response.',
          status: response.status,
        },
      };
    }

    return { ok: true, data: body, status: response.status };
  }

  const id = encodeURIComponent;

  return {
    listProducts({ page, search }, options) {
      const query = new URLSearchParams({ page: String(page) });
      const trimmedSearch = search.trim();
      if (trimmedSearch) {
        query.set('search', trimmedSearch);
      }
      return send({ path: `/products?${query.toString()}`, signal: options?.signal }, isProductPage);
    },
    getProduct(productId, options) {
      return send({ path: `/products/${id(productId)}`, signal: options?.signal }, isProduct);
    },
    getQuote(productId, quantity, options) {
      return send(
        { path: `/products/${id(productId)}/quote?quantity=${quantity}`, signal: options?.signal },
        isQuote,
      );
    },
    getCheckoutConfig(options) {
      return send({ path: '/checkout/config', signal: options?.signal }, isCheckoutConfig);
    },
    registerCustomer(input, options) {
      return send({ path: '/customers', method: 'POST', body: input, signal: options?.signal }, isCustomer);
    },
    getCustomer(customerId, options) {
      return send({ path: `/customers/${id(customerId)}`, signal: options?.signal }, isCustomer);
    },
    createTransaction(input, idempotencyKey, options) {
      return send(
        {
          path: '/transactions',
          method: 'POST',
          body: input,
          headers: { 'Idempotency-Key': idempotencyKey },
          signal: options?.signal,
        },
        isTransaction,
      );
    },
    getTransaction(transactionId, options) {
      return send({ path: `/transactions/${id(transactionId)}`, signal: options?.signal }, isTransaction);
    },
    getTransactionDelivery(transactionId, options) {
      return send(
        { path: `/transactions/${id(transactionId)}/delivery`, signal: options?.signal },
        isDelivery,
      );
    },
  };
}
