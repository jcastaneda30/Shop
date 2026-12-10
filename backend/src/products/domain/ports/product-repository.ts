import type { Product } from '../entities/product';

export const PRODUCT_REPOSITORY = Symbol('ProductRepository');

export type ProductPageQuery = {
  page: number;
  pageSize: number;
  search?: string;
};

export interface ProductRepository {
  /** Active products only, ordered by name. Each product carries only its main image. */
  findPage(
    query: ProductPageQuery,
  ): Promise<{ items: Product[]; totalItems: number }>;
  /** An active product with all its images, or null when it does not exist or is inactive. */
  findById(id: string): Promise<Product | null>;
}
