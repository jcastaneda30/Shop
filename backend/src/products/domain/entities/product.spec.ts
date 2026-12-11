import { Product, type ProductProps } from './product';

const image = (position: number) => ({
  objectKey: `products/p1/${position}.webp`,
  altText: `View ${position}`,
  width: 800,
  height: 800,
  position,
});

const props: ProductProps = {
  id: 'p1',
  name: 'Wireless Headphones',
  description: 'Over-ear headphones.',
  priceInCents: 25000000,
  stock: 12,
  isActive: true,
  images: [image(1), image(0)],
};

describe('Product', () => {
  it('creates a product with its images sorted by position', () => {
    const result = Product.create(props);

    expect(result.ok && result.value.images.map((i) => i.position)).toEqual([
      0, 1,
    ]);
    expect(result.ok && result.value.mainImage()).toEqual(image(0));
  });

  it('has no main image when it has no images', () => {
    const result = Product.create({ ...props, images: [image(1)] });

    expect(result.ok && result.value.mainImage()).toBeNull();
  });

  it.each([
    ['an empty name', { name: '  ' }],
    ['a price of zero', { priceInCents: 0 }],
    ['a fractional price', { priceInCents: 10.5 }],
    ['a negative stock', { stock: -1 }],
    ['a fractional stock', { stock: 1.5 }],
  ])('rejects %s', (_case, change) => {
    expect(Product.create({ ...props, ...change })).toEqual({
      ok: false,
      error: { code: 'INVALID_PRODUCT', reason: expect.any(String) as string },
    });
  });
});
