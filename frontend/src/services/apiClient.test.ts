/**
 * @jest-environment node
 */
// Runs in node, which has the fetch Response class that jsdom does not provide.
import { createApiClient, type FetchImpl } from './apiClient';
import {
  checkoutConfigFixture,
  createTransactionInputFixture,
  customerFixture,
  customerIdFixture,
  customerInputFixture,
  deliveryFixture,
  insufficientStockErrorFixture,
  pendingTransactionFixture,
  productFixture,
  productIdFixture,
  productPageFixture,
  quoteFixture,
  transactionIdFixture,
} from './fixtures';

const baseUrl = 'http://api.test';
const idempotencyKey = '3b241101-e2bb-4255-8caf-4136c566a962';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function fakeFetch(response: Response | (() => Promise<Response>)) {
  return jest.fn<ReturnType<FetchImpl>, Parameters<FetchImpl>>(() =>
    typeof response === 'function' ? response() : Promise.resolve(response),
  );
}

function requestOf(fetchImpl: jest.Mock<ReturnType<FetchImpl>, Parameters<FetchImpl>>) {
  const [url, init] = fetchImpl.mock.calls[0];
  return { url: String(url), init: init ?? {} };
}

describe('createApiClient', () => {
  describe('success responses', () => {
    it('lists products with the page and search in the query string', async () => {
      const fetchImpl = fakeFetch(jsonResponse(productPageFixture));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.listProducts({ page: 2, search: 'head phones' });

      expect(result).toEqual({ ok: true, data: productPageFixture, status: 200 });
      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/products?page=2&search=head+phones`);
    });

    it('lists products without a search when it is empty', async () => {
      const fetchImpl = fakeFetch(jsonResponse(productPageFixture));
      const api = createApiClient(baseUrl, fetchImpl);

      await api.listProducts({ page: 1, search: '' });

      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/products?page=1`);
    });

    it('gets a product by id', async () => {
      const fetchImpl = fakeFetch(jsonResponse(productFixture));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getProduct(productIdFixture);

      expect(result).toEqual({ ok: true, data: productFixture, status: 200 });
      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/products/${productIdFixture}`);
    });

    it('gets a quote for a quantity', async () => {
      const fetchImpl = fakeFetch(jsonResponse(quoteFixture));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getQuote(productIdFixture, 2);

      expect(result).toEqual({ ok: true, data: quoteFixture, status: 200 });
      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/products/${productIdFixture}/quote?quantity=2`);
    });

    it('gets the checkout config', async () => {
      const fetchImpl = fakeFetch(jsonResponse(checkoutConfigFixture));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getCheckoutConfig();

      expect(result).toEqual({ ok: true, data: checkoutConfigFixture, status: 200 });
      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/checkout/config`);
    });

    it('registers a customer with a json body', async () => {
      const fetchImpl = fakeFetch(jsonResponse(customerFixture, 201));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.registerCustomer(customerInputFixture);

      expect(result).toEqual({ ok: true, data: customerFixture, status: 201 });
      const { url, init } = requestOf(fetchImpl);
      expect(url).toBe(`${baseUrl}/customers`);
      expect(init.method).toBe('POST');
      expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
      expect(JSON.parse(String(init.body))).toEqual(customerInputFixture);
    });

    it('gets a customer by id', async () => {
      const fetchImpl = fakeFetch(jsonResponse(customerFixture));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getCustomer(customerIdFixture);

      expect(result.ok).toBe(true);
      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/customers/${customerIdFixture}`);
    });

    it('creates a transaction with the idempotency key header', async () => {
      const fetchImpl = fakeFetch(jsonResponse(pendingTransactionFixture, 201));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.createTransaction(createTransactionInputFixture, idempotencyKey);

      expect(result).toEqual({ ok: true, data: pendingTransactionFixture, status: 201 });
      const { url, init } = requestOf(fetchImpl);
      expect(url).toBe(`${baseUrl}/transactions`);
      expect(init.method).toBe('POST');
      expect(new Headers(init.headers).get('Idempotency-Key')).toBe(idempotencyKey);
      expect(JSON.parse(String(init.body))).toEqual(createTransactionInputFixture);
    });

    it('gets a transaction by id', async () => {
      const fetchImpl = fakeFetch(jsonResponse(pendingTransactionFixture));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getTransaction(transactionIdFixture);

      expect(result).toEqual({ ok: true, data: pendingTransactionFixture, status: 200 });
      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/transactions/${transactionIdFixture}`);
    });

    it('gets the delivery of a transaction', async () => {
      const fetchImpl = fakeFetch(jsonResponse(deliveryFixture));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getTransactionDelivery(transactionIdFixture);

      expect(result).toEqual({ ok: true, data: deliveryFixture, status: 200 });
      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/transactions/${transactionIdFixture}/delivery`);
    });

    it('removes a trailing slash from the base url', async () => {
      const fetchImpl = fakeFetch(jsonResponse(productFixture));
      const api = createApiClient(`${baseUrl}/`, fetchImpl);

      await api.getProduct(productIdFixture);

      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/products/${productIdFixture}`);
    });

    it('encodes path ids', async () => {
      const fetchImpl = fakeFetch(jsonResponse(productFixture));
      const api = createApiClient(baseUrl, fetchImpl);

      await api.getProduct('a/b');

      expect(requestOf(fetchImpl).url).toBe(`${baseUrl}/products/a%2Fb`);
    });

    it('passes the abort signal to fetch', async () => {
      const fetchImpl = fakeFetch(jsonResponse(pendingTransactionFixture));
      const api = createApiClient(baseUrl, fetchImpl);
      const controller = new AbortController();

      await api.getTransaction(transactionIdFixture, { signal: controller.signal });

      expect(requestOf(fetchImpl).init.signal).toBe(controller.signal);
    });
  });

  describe('failures never throw', () => {
    it('returns the contract error body of an http error', async () => {
      const fetchImpl = fakeFetch(jsonResponse(insufficientStockErrorFixture, 409));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getQuote(productIdFixture, 5);

      expect(result).toEqual({
        ok: false,
        error: {
          code: 'INSUFFICIENT_STOCK',
          message: 'Only 2 units are available.',
          status: 409,
          details: { availableStock: 2 },
        },
      });
    });

    it('returns HTTP_ERROR when an error has no contract body', async () => {
      const fetchImpl = fakeFetch(new Response('<html>Bad gateway</html>', { status: 502 }));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getCheckoutConfig();

      expect(result).toEqual({
        ok: false,
        error: { code: 'HTTP_ERROR', message: 'The server answered with status 502.', status: 502 },
      });
    });

    it('returns INVALID_RESPONSE when a success body fails its guard', async () => {
      const fetchImpl = fakeFetch(jsonResponse({ ...productFixture, stock: 'many' }));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getProduct(productIdFixture);

      expect(result).toEqual({
        ok: false,
        error: { code: 'INVALID_RESPONSE', message: 'The server sent an unexpected response.', status: 200 },
      });
    });

    it('returns INVALID_RESPONSE when a success body is not json', async () => {
      const fetchImpl = fakeFetch(new Response('not json', { status: 200 }));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getProduct(productIdFixture);

      expect(result.ok).toBe(false);
      expect(!result.ok && result.error.code).toBe('INVALID_RESPONSE');
    });

    it('returns NETWORK_ERROR when fetch rejects', async () => {
      const fetchImpl = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.createTransaction(createTransactionInputFixture, idempotencyKey);

      expect(result).toEqual({
        ok: false,
        error: { code: 'NETWORK_ERROR', message: 'Could not reach the server.', status: 0 },
      });
    });

    it('returns ABORTED when the request was cancelled', async () => {
      const fetchImpl = fakeFetch(() => Promise.reject(new DOMException('Aborted', 'AbortError')));
      const api = createApiClient(baseUrl, fetchImpl);

      const result = await api.getTransaction(transactionIdFixture);

      expect(result).toEqual({
        ok: false,
        error: { code: 'ABORTED', message: 'The request was cancelled.', status: 0 },
      });
    });
  });
});
