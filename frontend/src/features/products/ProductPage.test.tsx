import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { productFixture } from '@/services/fixtures';
import type { Product } from '@/services/apiTypes';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { ProductPage } from './ProductPage';

function renderProductPage(answer = ok<Product>(productFixture)) {
  const { store, api } = createTestStore();
  api.getProduct.mockResolvedValue(answer);
  const rendered = renderRoutes(
    [
      { path: '/', element: <h1>Products</h1> },
      { path: '/products/:productId', element: <ProductPage /> },
    ],
    { path: `/products/${productFixture.id}`, store },
  );
  return { ...rendered, api };
}

describe('ProductPage', () => {
  it('shows a loading state', () => {
    const { store, api } = createTestStore();
    api.getProduct.mockReturnValue(new Promise(() => undefined));

    renderRoutes([{ path: '/products/:productId', element: <ProductPage /> }], {
      path: `/products/${productFixture.id}`,
      store,
    });

    expect(screen.getByRole('status', { name: 'Loading product' })).toBeInTheDocument();
  });

  it('shows the name, description, price, stock and gallery', async () => {
    const { api } = renderProductPage();

    expect(await screen.findByRole('heading', { name: 'Wireless Headphones' })).toBeInTheDocument();
    expect(api.getProduct).toHaveBeenCalledWith(productFixture.id, expect.anything());
    expect(screen.getByText('Over-ear headphones with noise cancelling.')).toBeInTheDocument();
    expect(screen.getByText('$ 250.000')).toBeInTheDocument();
    expect(screen.getByText('12 units in stock')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Wireless Headphones images' })).toBeInTheDocument();
  });

  it('shows "Product not found" with a link to the list', async () => {
    renderProductPage(fail({ code: 'PRODUCT_NOT_FOUND', status: 404 }));

    expect(await screen.findByRole('heading', { name: 'Product not found' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Back to products' }));
    expect(await screen.findByRole('heading', { name: 'Products' })).toBeInTheDocument();
  });

  it('treats a malformed product id as not found', async () => {
    renderProductPage(fail({ code: 'VALIDATION_ERROR', status: 400 }));

    expect(await screen.findByRole('heading', { name: 'Product not found' })).toBeInTheDocument();
  });

  it('shows other errors with a retry button', async () => {
    const { api } = renderProductPage(fail({ code: 'NETWORK_ERROR', status: 0 }));

    expect(await screen.findByText('We could not load this product.')).toBeInTheDocument();
    api.getProduct.mockResolvedValue(ok(productFixture));
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Wireless Headphones' })).toBeInTheDocument();
  });

  it('disables buying when the product is out of stock', async () => {
    renderProductPage(ok({ ...productFixture, stock: 0 }));

    expect(await screen.findByText('Out of stock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay with credit card' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
  });

  it('limits the quantity to the stock', async () => {
    renderProductPage(ok({ ...productFixture, stock: 2 }));
    const increase = await screen.findByRole('button', { name: 'Increase quantity' });

    await userEvent.click(increase);
    await userEvent.click(increase);

    expect(screen.getByRole('status', { name: 'Quantity' })).toHaveTextContent('2');
  });

  it('starts the checkout with the chosen quantity', async () => {
    const { store } = renderProductPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Increase quantity' }));

    await userEvent.click(screen.getByRole('button', { name: 'Pay with credit card' }));

    expect(store.getState().checkout).toMatchObject({ step: 'form', productId: productFixture.id, quantity: 2 });
  });
});
