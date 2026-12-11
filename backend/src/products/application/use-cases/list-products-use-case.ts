import { ok, type Result } from '../../../shared/domain/result';
import type { ImageUrlBuilder } from '../../domain/ports/image-url-builder';
import type { ProductRepository } from '../../domain/ports/product-repository';
import { toImageView, type ImageView } from '../image-view';

export const PRODUCTS_PAGE_SIZE = 15;

export type ListProductsInput = { page: number; search?: string };

export type ProductSummary = {
  id: string;
  name: string;
  priceInCents: number;
  stock: number;
  mainImage: ImageView | null;
};

export type ListProductsOutput = {
  items: ProductSummary[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
};

/** UC-01 List products: active products in pages of 15, optionally filtered by name. */
export class ListProductsUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly imageUrls: ImageUrlBuilder,
  ) {}

  async execute(
    input: ListProductsInput,
  ): Promise<Result<ListProductsOutput, never>> {
    const { items, totalItems } = await this.products.findPage({
      page: input.page,
      pageSize: PRODUCTS_PAGE_SIZE,
      search: input.search,
    });
    return ok({
      items: items.map((product) => {
        const mainImage = product.mainImage();
        return {
          id: product.id,
          name: product.name,
          priceInCents: product.priceInCents,
          stock: product.stock,
          mainImage: mainImage && toImageView(mainImage, this.imageUrls),
        };
      }),
      page: input.page,
      pageSize: PRODUCTS_PAGE_SIZE,
      totalItems,
      totalPages: Math.ceil(totalItems / PRODUCTS_PAGE_SIZE),
    });
  }
}
