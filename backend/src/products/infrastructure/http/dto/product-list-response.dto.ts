import type { ListProductsOutput } from '../../../application/use-cases/list-products-use-case';
import { ProductSummaryResponseDto } from './product-summary-response.dto';

export class ProductListResponseDto {
  items: ProductSummaryResponseDto[];
  page: number;
  pageSize: number;
  totalItems: number;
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
