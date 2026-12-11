import { ApiProperty } from '@nestjs/swagger';
import type { ListProductsOutput } from '../../../application/use-cases/list-products-use-case';
import { ProductSummaryResponseDto } from './product-summary-response.dto';

export class ProductListResponseDto {
  @ApiProperty({ type: [ProductSummaryResponseDto] })
  items: ProductSummaryResponseDto[];

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 15 })
  pageSize: number;

  @ApiProperty({ example: 20 })
  totalItems: number;

  @ApiProperty({ example: 2 })
  totalPages: number;

  static from(output: ListProductsOutput): ProductListResponseDto {
    return Object.assign(new ProductListResponseDto(), {
      items: output.items.map((item) => ProductSummaryResponseDto.from(item)),
      page: output.page,
      pageSize: output.pageSize,
      totalItems: output.totalItems,
      totalPages: output.totalPages,
    });
  }
}
