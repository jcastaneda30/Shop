import { productFixture, productPageFixture } from '@/services/fixtures';
import type { ProductPage } from '@/services/apiTypes';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { fetchProduct, fetchProducts } from './productsThunks';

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

describe('fetchProduct', () => {
  it('loads the product', async () => {
    const { store, api } = createTestStore();
    api.getProduct.mockResolvedValue(ok(productFixture));

    const pending = store.dispatch(fetchProduct(productFixture.id));
    expect(store.getState().products.selected).toMatchObject({ status: 'loading', productId: productFixture.id });
    await pending;

    expect(api.getProduct).toHaveBeenCalledWith(productFixture.id, { signal: expect.any(AbortSignal) });
    expect(store.getState().products.selected).toMatchObject({ status: 'succeeded', product: productFixture, error: null });
  });

  it('stores PRODUCT_NOT_FOUND', async () => {
    const { store, api } = createTestStore();
    api.getProduct.mockResolvedValue(fail({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.', status: 404 }));

    await store.dispatch(fetchProduct(productFixture.id));

    expect(store.getState().products.selected).toMatchObject({
      status: 'failed',
      product: null,
      error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' },
    });
  });

  it('keeps the product on screen while the same product is refetched', async () => {
    const { store, api } = createTestStore();
    api.getProduct.mockResolvedValueOnce(ok(productFixture)).mockReturnValueOnce(new Promise(() => undefined));
    await store.dispatch(fetchProduct(productFixture.id));

    store.dispatch(fetchProduct(productFixture.id));

    expect(store.getState().products.selected).toMatchObject({ status: 'loading', product: productFixture });
  });

  it('drops the previous product when another product is requested', async () => {
    const { store, api } = createTestStore();
    api.getProduct.mockResolvedValueOnce(ok(productFixture)).mockReturnValueOnce(new Promise(() => undefined));
    await store.dispatch(fetchProduct(productFixture.id));

    store.dispatch(fetchProduct('00000000-0000-4000-8000-000000000001'));

    expect(store.getState().products.selected.product).toBeNull();
  });

  it('ignores the answer of an older request', async () => {
    const { store, api } = createTestStore();
    let resolveOlder: (value: ReturnType<typeof ok<typeof productFixture>>) => void = () => undefined;
    const other = { ...productFixture, id: '00000000-0000-4000-8000-000000000001', name: 'Other' };
    api.getProduct
      .mockImplementationOnce(() => new Promise((resolve) => (resolveOlder = resolve)))
      .mockResolvedValueOnce(ok(other));

    const first = store.dispatch(fetchProduct(productFixture.id));
    await store.dispatch(fetchProduct(other.id));
    resolveOlder(ok(productFixture));
    await first;

    expect(store.getState().products.selected.product).toBe(other);
  });
});
