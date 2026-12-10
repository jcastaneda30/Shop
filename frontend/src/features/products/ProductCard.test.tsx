import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { productPageFixture } from '@/services/fixtures';
import { renderRoutes } from '@/test/render';
import { ProductCard } from './ProductCard';

const product = productPageFixture.items[0];

function renderCard(item = product) {
  return renderRoutes([
    { path: '/', element: <ProductCard product={item} /> },
    { path: '/products/:productId', element: <h1>Product page</h1> },
  ]);
}

describe('ProductCard', () => {
  it('shows the image, name, price and stock', () => {
    renderCard();

    const image = screen.getByRole('img', { name: 'Black wireless headphones' });
    expect(image).toHaveAttribute('src', product.mainImage?.url);
    expect(image).toHaveAttribute('width', '800');
    expect(image).toHaveAttribute('height', '800');
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('decoding', 'async');
    expect(screen.getByText('Wireless Headphones')).toBeInTheDocument();
    expect(screen.getByText('$ 250.000')).toBeInTheDocument();
    expect(screen.getByText('12 in stock')).toBeInTheDocument();
  });

  it('shows an out of stock badge when there is no stock', () => {
    renderCard({ ...product, stock: 0 });

    expect(screen.getByText('Out of stock')).toBeInTheDocument();
    expect(screen.queryByText(/in stock/)).not.toBeInTheDocument();
  });

  it('shows a placeholder of the same size when there is no image', () => {
    renderCard({ ...product, mainImage: null });

    expect(screen.getByRole('img', { name: 'No image available' })).toBeInTheDocument();
  });

  it('links the whole card to the product page', async () => {
    const { router } = renderCard();

    await userEvent.click(screen.getByRole('link', { name: /Wireless Headphones/ }));

    expect(router.state.location.pathname).toBe(`/products/${product.id}`);
  });
});
