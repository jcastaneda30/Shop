import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { productPageFixture } from '@/services/fixtures';
import type { ProductPage } from '@/services/apiTypes';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { ProductListPage } from './ProductListPage';
import { SEARCH_DEBOUNCE_MS } from './ProductSearch';

const twoPages: ProductPage = { ...productPageFixture, totalItems: 20, totalPages: 2 };

function renderPage(path = '/', answer = ok(twoPages)) {
  const { store, api } = createTestStore();
  api.listProducts.mockResolvedValue(answer);
  const rendered = renderRoutes(
    [
      { path: '/', element: <ProductListPage /> },
      { path: '/products/:productId', element: <h1>Product page</h1> },
    ],
    { path, store },
  );
  return { ...rendered, api };
}

describe('ProductListPage', () => {
  it('shows skeleton cards while loading', () => {
    const { store, api } = createTestStore();
    api.listProducts.mockReturnValue(new Promise(() => undefined));

    renderRoutes([{ path: '/', element: <ProductListPage /> }], { store });

    expect(screen.getByRole('status', { name: 'Loading products' })).toBeInTheDocument();
  });

  it('renders the cards of the first page', async () => {
    const { api } = renderPage();

    expect(await screen.findByRole('link', { name: /Wireless Headphones/ })).toBeInTheDocument();
    expect(api.listProducts).toHaveBeenCalledWith({ page: 1, search: '' }, expect.anything());
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  });

  it('reads the page and search from the url', async () => {
    const { api } = renderPage('/?page=2&search=head');

    await screen.findByRole('link', { name: /Wireless Headphones/ });

    expect(api.listProducts).toHaveBeenCalledWith({ page: 2, search: 'head' }, expect.anything());
    expect(screen.getByRole('searchbox', { name: 'Search products' })).toHaveValue('head');
  });

  it('falls back to page 1 when the page in the url is invalid', async () => {
    const { api } = renderPage('/?page=abc');

    await screen.findByRole('link', { name: /Wireless Headphones/ });

    expect(api.listProducts).toHaveBeenCalledWith({ page: 1, search: '' }, expect.anything());
  });

  it('moves to page 2 with Next and keeps it in the url', async () => {
    const { api, router } = renderPage();
    await screen.findByRole('link', { name: /Wireless Headphones/ });

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(router.state.location.search).toBe('?page=2');
    expect(api.listProducts).toHaveBeenLastCalledWith({ page: 2, search: '' }, expect.anything());
  });

  it('searches after the debounce and goes back to page 1', async () => {
    jest.useFakeTimers();
    try {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const { api, router } = renderPage('/?page=2');
      await screen.findByRole('link', { name: /Wireless Headphones/ });

      await user.type(screen.getByRole('searchbox', { name: 'Search products' }), 'head');
      expect(api.listProducts).toHaveBeenCalledTimes(1);
      await act(async () => {
        jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
      });

      expect(router.state.location.search).toBe('?search=head');
      expect(api.listProducts).toHaveBeenLastCalledWith({ page: 1, search: 'head' }, expect.anything());
      expect(api.listProducts).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows the empty state', async () => {
    renderPage('/', ok({ ...productPageFixture, items: [], totalItems: 0 }));

    expect(await screen.findByText('No products found')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('shows the error state and retries', async () => {
    const { api } = renderPage('/', fail({ code: 'NETWORK_ERROR' }));

    expect(await screen.findByText('We could not load the products.')).toBeInTheDocument();
    api.listProducts.mockResolvedValue(ok(twoPages));
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: /Wireless Headphones/ })).toBeInTheDocument();
    expect(api.listProducts).toHaveBeenCalledTimes(2);
  });

  it('navigates to the product page when a card is clicked', async () => {
    const { router } = renderPage();

    await userEvent.click(await screen.findByRole('link', { name: /Wireless Headphones/ }));

    expect(router.state.location.pathname).toBe(`/products/${productPageFixture.items[0].id}`);
  });

  it('cancels the request of the previous query when the query changes', async () => {
    const { api } = renderPage();
    await screen.findByRole('link', { name: /Wireless Headphones/ });
    const firstSignal = api.listProducts.mock.calls[0][1]?.signal;

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(firstSignal?.aborted).toBe(true);
  });
});
