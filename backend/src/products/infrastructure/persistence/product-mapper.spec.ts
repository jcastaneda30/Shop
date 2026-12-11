import { productRecord } from '../../../../test/support/product-records';
import { ProductMapper } from './product-mapper';

describe('ProductMapper.toDomain', () => {
  it('maps a record and its images to the entity', () => {
    const product = ProductMapper.toDomain(productRecord());

    expect(product.id).toBe('p1');
    expect(product.priceInCents).toBe(25000000);
    expect(product.mainImage()).toEqual({
      objectKey: 'products/p1/0.webp',
      altText: 'Front view',
      width: 800,
      height: 800,
      position: 0,
    });
  });

  it('fails loudly on a corrupt record', () => {
    expect(() => ProductMapper.toDomain(productRecord({ stock: -1 }))).toThrow(
      /p1/,
    );
  });
});
