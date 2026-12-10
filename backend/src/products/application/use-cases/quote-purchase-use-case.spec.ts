import { InMemoryProductRepository } from '../../../../test/support/in-memory-product-repository';
import { aProduct } from '../../../../test/support/product-fixtures';
import { QuotePurchaseUseCase } from './quote-purchase-use-case';

const fees = { baseFeeInCents: 300000, deliveryFeeInCents: 1000000 };

describe('QuotePurchaseUseCase', () => {
  const useCase = new QuotePurchaseUseCase(
    new InMemoryProductRepository([
      aProduct({ id: 'p1', stock: 12 }),
      aProduct({ id: 'few', stock: 3 }),
      aProduct({ id: 'empty', stock: 0 }),
      aProduct({ id: 'off', isActive: false }),
    ]),
    fees,
  );

  it('returns the amounts and the available stock', async () => {
    expect(await useCase.execute({ productId: 'p1', quantity: 2 })).toEqual({
      ok: true,
      value: {
        productId: 'p1',
        quantity: 2,
        availableStock: 12,
        unitPriceInCents: 25000000,
        productAmountInCents: 50000000,
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1000000,
        totalInCents: 51300000,
        currency: 'COP',
      },
    });
  });

  it.each(['unknown', 'off'])(
    'returns PRODUCT_NOT_FOUND for %s',
    async (productId) => {
      const result = await useCase.execute({ productId, quantity: 1 });

      expect(!result.ok && result.error.code).toBe('PRODUCT_NOT_FOUND');
    },
  );

  it.each([
    ['more units than in stock', 'few', 4, 3],
    ['a product with no stock', 'empty', 1, 0],
  ])(
    'returns INSUFFICIENT_STOCK for %s',
    async (_case, productId, quantity, availableStock) => {
      expect(await useCase.execute({ productId, quantity })).toEqual({
        ok: false,
        error: { code: 'INSUFFICIENT_STOCK', availableStock },
      });
    },
  );

  it('returns INVALID_QUANTITY before reading the product', async () => {
    const result = await useCase.execute({ productId: 'p1', quantity: 0 });

    expect(!result.ok && result.error.code).toBe('INVALID_QUANTITY');
  });
});
