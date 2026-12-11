import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrorResponses } from '../../../shared/infrastructure/http/error-response.dto';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { GetProductUseCase } from '../../application/use-cases/get-product-use-case';
import { QuotePurchaseUseCase } from '../../application/use-cases/quote-purchase-use-case';
import { ListProductsUseCase } from '../../application/use-cases/list-products-use-case';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { ProductListResponseDto } from './dto/product-list-response.dto';
import { ProductResponseDto } from './dto/product-response.dto';
import { QuoteQueryDto } from './dto/quote-query.dto';
import { QuoteResponseDto } from './dto/quote-response.dto';

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(
    private readonly listProducts: ListProductsUseCase,
    private readonly getProduct: GetProductUseCase,
    private readonly quotePurchase: QuotePurchaseUseCase,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List the active products, 15 per page, optionally by name',
  })
  @ApiOkResponse({ type: ProductListResponseDto })
  @ApiErrorResponses('VALIDATION_ERROR')
  async list(
    @Query() query: ListProductsQueryDto,
  ): Promise<ProductListResponseDto> {
    const result = await this.listProducts.execute({
      page: query.page,
      search: query.search,
    });
    return sendResult(result, (output) => ProductListResponseDto.from(output));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a product with its images' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiErrorResponses('VALIDATION_ERROR', 'PRODUCT_NOT_FOUND')
  async get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<ProductResponseDto> {
    const result = await this.getProduct.execute({ productId: id });
    return sendResult(result, (output) => ProductResponseDto.from(output));
  }

  @Get(':id/quote')
  @ApiOperation({
    summary: 'Quote a purchase: amounts and fees, without reserving stock',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: QuoteResponseDto })
  @ApiErrorResponses(
    'VALIDATION_ERROR',
    'PRODUCT_NOT_FOUND',
    'INSUFFICIENT_STOCK',
  )
  async quote(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query() query: QuoteQueryDto,
  ): Promise<QuoteResponseDto> {
    const result = await this.quotePurchase.execute({
      productId: id,
      quantity: query.quantity,
    });
    return sendResult(result, (output) => QuoteResponseDto.from(output));
  }
}
