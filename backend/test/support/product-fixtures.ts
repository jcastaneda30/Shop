import {
  Product,
  type ProductProps,
} from '../../src/products/domain/entities/product';

export const productImage = (productId: string, position: number) => ({
  objectKey: `products/${productId}/${position}.webp`,
  altText: `View ${position}`,
  width: 800,
  height: 800,
  position,
});

/** Builds a valid product; any field can be overridden. */
export function aProduct(overrides: Partial<ProductProps> = {}): Product {
  const id = overrides.id ?? '6f1c1f9e-6f5e-4a51-9a59-000000000001';
  const result = Product.create({
    id,
    name: 'Wireless Headphones',
    description: 'Over-ear headphones.',
    priceInCents: 25000000,
    stock: 12,
    isActive: true,
    images: [productImage(id, 0), productImage(id, 1)],
    ...overrides,
  });
  if (!result.ok) throw new Error(result.error.reason);
  return result.value;
}
