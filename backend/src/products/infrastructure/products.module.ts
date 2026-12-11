import { Module } from '@nestjs/common';
import { GetProductUseCase } from '../application/use-cases/get-product-use-case';
import { QuotePurchaseUseCase } from '../application/use-cases/quote-purchase-use-case';
import { ListProductsUseCase } from '../application/use-cases/list-products-use-case';
import {
  IMAGE_URL_BUILDER,
  type ImageUrlBuilder,
} from '../domain/ports/image-url-builder';
import {
  PRODUCT_REPOSITORY,
  type ProductRepository,
} from '../domain/ports/product-repository';
import {
  APP_CONFIG,
  type AppConfig,
} from '../../shared/infrastructure/config/app-config';
import { FEE_POLICY, type FeePolicy } from '../domain/ports/fee-policy';
import { configFeePolicy } from './config/config-fee-policy';
import { ProductsController } from './http/products.controller';
import { CdnImageUrlBuilder } from './images/cdn-image-url-builder';
import { PrismaProductRepository } from './persistence/prisma-product-repository';

@Module({
  controllers: [ProductsController],
  providers: [
    { provide: PRODUCT_REPOSITORY, useClass: PrismaProductRepository },
    { provide: IMAGE_URL_BUILDER, useClass: CdnImageUrlBuilder },
    {
      provide: FEE_POLICY,
      useFactory: (config: AppConfig) => configFeePolicy(config),
      inject: [APP_CONFIG],
    },
    {
      provide: ListProductsUseCase,
      useFactory: (products: ProductRepository, imageUrls: ImageUrlBuilder) =>
        new ListProductsUseCase(products, imageUrls),
      inject: [PRODUCT_REPOSITORY, IMAGE_URL_BUILDER],
    },
    {
      provide: GetProductUseCase,
      useFactory: (products: ProductRepository, imageUrls: ImageUrlBuilder) =>
        new GetProductUseCase(products, imageUrls),
      inject: [PRODUCT_REPOSITORY, IMAGE_URL_BUILDER],
    },
    {
      provide: QuotePurchaseUseCase,
      useFactory: (products: ProductRepository, fees: FeePolicy) =>
        new QuotePurchaseUseCase(products, fees),
      inject: [PRODUCT_REPOSITORY, FEE_POLICY],
    },
  ],
  exports: [PRODUCT_REPOSITORY, IMAGE_URL_BUILDER, FEE_POLICY],
})
export class ProductsModule {}
