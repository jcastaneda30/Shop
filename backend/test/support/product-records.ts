import type { ProductRecordWithImages } from '../../src/products/infrastructure/persistence/product-mapper';

/** A Prisma product record, as the database returns it. */
export const productRecord = (
  overrides: Partial<ProductRecordWithImages> = {},
): ProductRecordWithImages => ({
  id: 'p1',
  name: 'Wireless Headphones',
  description: 'Over-ear headphones.',
  priceInCents: 25000000,
  stock: 12,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  images: [
    {
      id: 'i1',
      productId: 'p1',
      objectKey: 'products/p1/0.webp',
      altText: 'Front view',
      position: 0,
      width: 800,
      height: 800,
      createdAt: new Date(),
    },
  ],
  ...overrides,
});
