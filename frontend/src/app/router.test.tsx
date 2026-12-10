import { screen } from '@testing-library/react';
import { createTestStore } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { createAppRouter, routes } from './router';

function renderAt(path: string) {
  const { store, api } = createTestStore();
  api.listProducts.mockReturnValue(new Promise(() => undefined));
  api.getProduct.mockReturnValue(new Promise(() => undefined));
  renderRoutes(routes, { path, store });
}

describe('routes', () => {
  it('renders the product list at /', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Products' })).toBeInTheDocument();
  });

  it('renders the product page at /products/:productId', async () => {
    renderAt('/products/6f1c1f9e-6f5e-4a51-9a59-3d2b6a3c1e11');
    expect(await screen.findByRole('status', { name: 'Loading product' })).toBeInTheDocument();
  });

  it('renders the not found page for any other path', async () => {
    renderAt('/nowhere');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to products' })).toHaveAttribute('href', '/');
  });

  it('shows the shop header with a link home on every page', async () => {
    renderAt('/nowhere');
    expect(await screen.findByRole('link', { name: 'Shop' })).toHaveAttribute('href', '/');
  });
});

describe('createAppRouter', () => {
  it('creates a browser router with the app routes', () => {
    const router = createAppRouter();

    expect(router.routes).toHaveLength(routes.length);
    expect(router.state.location.pathname).toBe('/');
  });
});
