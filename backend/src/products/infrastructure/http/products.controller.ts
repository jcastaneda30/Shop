import { Controller, Get, Query } from '@nestjs/common';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { ListProductsUseCase } from '../../application/use-cases/list-products-use-case';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { ProductListResponseDto } from './dto/product-list-response.dto';

@Controller('products')
export class ProductsController {
  constructor(private readonly listProducts: ListProductsUseCase) {}

  @Get()
  async list(
    @Query() query: ListProductsQueryDto,
  ): Promise<ProductListResponseDto> {
    const result = await this.listProducts.execute({
      page: query.page,
      search: query.search,
    });
    return sendResult(result, (output) => ProductListResponseDto.from(output));
  }
}
