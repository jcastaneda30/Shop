import type { ProductSummary } from '../../../application/use-cases/list-products-use-case';
import { ImageResponseDto } from './image-response.dto';

export class ProductSummaryResponseDto {
  id: string;
  name: string;
  priceInCents: number;
  stock: number;
  mainImage: ImageResponseDto | null;

  static from(product: ProductSummary): ProductSummaryResponseDto {
    return Object.assign(new ProductSummaryResponseDto(), {
      id: product.id,
      name: product.name,
      priceInCents: product.priceInCents,
      stock: product.stock,
      mainImage: product.mainImage && ImageResponseDto.from(product.mainImage),
    });
  }
}
