import { ApiProperty } from '@nestjs/swagger';
import type { ProductSummary } from '../../../application/use-cases/list-products-use-case';
import { ImageResponseDto } from './image-response.dto';

export class ProductSummaryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ example: 25000000 })
  priceInCents: number;

  @ApiProperty({ example: 12 })
  stock: number;

  @ApiProperty({ type: ImageResponseDto, nullable: true })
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
