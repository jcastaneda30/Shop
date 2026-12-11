import { ApiProperty } from '@nestjs/swagger';
import type { GetProductOutput } from '../../../application/use-cases/get-product-use-case';
import { ImageResponseDto } from './image-response.dto';

export class ProductResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ example: 25000000 })
  priceInCents: number;

  @ApiProperty({ example: 12 })
  stock: number;

  @ApiProperty({ enum: ['COP'] })
  currency: 'COP';

  @ApiProperty({ type: [ImageResponseDto] })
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
