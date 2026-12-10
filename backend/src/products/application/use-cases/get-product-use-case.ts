import { err, ok, type Result } from '../../../shared/domain/result';
import type { ProductNotFound } from '../../domain/errors/product-errors';
import type { ImageUrlBuilder } from '../../domain/ports/image-url-builder';
import type { ProductRepository } from '../../domain/ports/product-repository';
import { toImageView, type ImageView } from '../image-view';

export type GetProductInput = { productId: string };

export type GetProductOutput = {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  stock: number;
  currency: 'COP';
  images: ImageView[];
};

export type GetProductError = ProductNotFound;

/** UC-02 Get product: an active product with all its images, or PRODUCT_NOT_FOUND. */
export class GetProductUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly imageUrls: ImageUrlBuilder,
  ) {}

  async execute(
    input: GetProductInput,
  ): Promise<Result<GetProductOutput, GetProductError>> {
    const product = await this.products.findById(input.productId);
    if (!product) {
      return err({ code: 'PRODUCT_NOT_FOUND', productId: input.productId });
    }
    return ok({
      id: product.id,
      name: product.name,
      description: product.description,
      priceInCents: product.priceInCents,
      stock: product.stock,
      currency: 'COP',
      images: product.images.map((image) => toImageView(image, this.imageUrls)),
    });
  }
}
