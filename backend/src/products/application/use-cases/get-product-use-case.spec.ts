import { InMemoryProductRepository } from '../../../../test/support/in-memory-product-repository';
import {
  aProduct,
  productImage,
} from '../../../../test/support/product-fixtures';
import { GetProductUseCase } from './get-product-use-case';

const urlBuilder = { build: (key: string) => `https://cdn.test/${key}` };

describe('GetProductUseCase', () => {
  const product = aProduct({
    id: 'p1',
    images: [productImage('p1', 1), productImage('p1', 0)],
  });
  const useCase = new GetProductUseCase(
    new InMemoryProductRepository([
      product,
      aProduct({ id: 'off', isActive: false }),
    ]),
    urlBuilder,
  );

  it('returns the product with every image in order', async () => {
    const result = await useCase.execute({ productId: 'p1' });

    expect(result).toEqual({
      ok: true,
      value: {
        id: 'p1',
        name: 'Wireless Headphones',
        description: 'Over-ear headphones.',
        priceInCents: 25000000,
        stock: 12,
        currency: 'COP',
        images: [0, 1].map((position) => ({
          url: `https://cdn.test/products/p1/${position}.webp`,
          altText: `View ${position}`,
          width: 800,
          height: 800,
          position,
        })),
      },
    });
  });

  it.each(['unknown', 'off'])(
    'returns PRODUCT_NOT_FOUND for %s',
    async (productId) => {
      expect(await useCase.execute({ productId })).toEqual({
        ok: false,
        error: { code: 'PRODUCT_NOT_FOUND', productId },
      });
    },
  );
});
