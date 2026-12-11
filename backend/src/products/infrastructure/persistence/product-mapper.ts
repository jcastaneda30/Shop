import type {
  Product as ProductRecord,
  ProductImage as ProductImageRecord,
} from '../../../generated/prisma/client';
import { Product } from '../../domain/entities/product';

export type ProductRecordWithImages = ProductRecord & {
  images: ProductImageRecord[];
};

export const ProductMapper = {
  /** Records come from our own database, so an invalid one is a bug, not an expected failure. */
  toDomain(record: ProductRecordWithImages): Product {
    const result = Product.create({
      id: record.id,
      name: record.name,
      description: record.description,
      priceInCents: record.priceInCents,
      stock: record.stock,
      isActive: record.isActive,
      images: record.images.map((image) => ({
        objectKey: image.objectKey,
        altText: image.altText,
        width: image.width,
        height: image.height,
        position: image.position,
      })),
    });
    if (!result.ok) {
      throw new Error(
        `Stored product ${record.id} is invalid: ${result.error.reason}`,
      );
    }
    return result.value;
  },
};
