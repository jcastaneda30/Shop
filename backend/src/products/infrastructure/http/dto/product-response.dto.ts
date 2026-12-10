import type { GetProductOutput } from '../../../application/use-cases/get-product-use-case';
import { ImageResponseDto } from './image-response.dto';

export class ProductResponseDto {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  stock: number;
  currency: 'COP';
  images: ImageResponseDto[];

  static from(product: GetProductOutput): ProductResponseDto {
    return Object.assign(new ProductResponseDto(), {
      id: product.id,
      name: product.name,
      description: product.description,
      priceInCents: product.priceInCents,
      stock: product.stock,
      currency: product.currency,
      images: product.images.map((image) => ImageResponseDto.from(image)),
    });
  }
}
