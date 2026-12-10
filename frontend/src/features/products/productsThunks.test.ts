import { productPageFixture } from '@/services/fixtures';
import type { ProductPage } from '@/services/apiTypes';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { fetchProducts } from './productsThunks';

describe('fetchProducts', () => {
  it('loads a page of products', async () => {
    const { store, api } = createTestStore();
    api.listProducts.mockResolvedValue(ok(productPageFixture));

    const pending = store.dispatch(fetchProducts({ page: 2, search: 'head' }));
    expect(store.getState().products.list.status).toBe('loading');
    await pending;

    expect(api.listProducts).toHaveBeenCalledWith({ page: 2, search: 'head' }, { signal: expect.any(AbortSignal) });
    expect(store.getState().products.list).toMatchObject({
      status: 'succeeded',
      page: productPageFixture,
      error: null,
    });
  });

  it('stores a serializable error when the request fails', async () => {
    const { store, api } = createTestStore();
    api.listProducts.mockResolvedValue(fail({ code: 'NETWORK_ERROR', message: 'Could not reach the server.' }));

    await store.dispatch(fetchProducts({ page: 1, search: '' }));

    expect(store.getState().products.list).toMatchObject({
      status: 'failed',
      error: { code: 'NETWORK_ERROR', message: 'Could not reach the server.' },
    });
  });

  it('shows only the newest response when an older one arrives later', async () => {
    const { store, api } = createTestStore();
    const older: ProductPage = { ...productPageFixture, totalItems: 99 };
    let resolveOlder: (value: ReturnType<typeof ok<ProductPage>>) => void = () => undefined;
    api.listProducts
      .mockImplementationOnce(() => new Promise((resolve) => (resolveOlder = resolve)))
      .mockResolvedValueOnce(ok(productPageFixture));

    const first = store.dispatch(fetchProducts({ page: 1, search: 'h' }));
    await store.dispatch(fetchProducts({ page: 1, search: 'head' }));
    resolveOlder(ok(older));
    await first;

    expect(store.getState().products.list.page).toBe(productPageFixture);
    expect(store.getState().products.list.status).toBe('succeeded');
  });

  it('ignores the failure of an older request', async () => {
    const { store, api } = createTestStore();
    let resolveOlder: (value: ReturnType<typeof fail<ProductPage>>) => void = () => undefined;
    api.listProducts
      .mockImplementationOnce(() => new Promise((resolve) => (resolveOlder = resolve)))
      .mockResolvedValueOnce(ok(productPageFixture));

    const first = store.dispatch(fetchProducts({ page: 1, search: 'h' }));
    await store.dispatch(fetchProducts({ page: 1, search: 'head' }));
    resolveOlder(fail({ code: 'ABORTED' }));
    await first;

    expect(store.getState().products.list).toMatchObject({ status: 'succeeded', error: null });
  });
});
