import { Module } from '@nestjs/common';
import { GetProductUseCase } from '../application/use-cases/get-product-use-case';
import { ListProductsUseCase } from '../application/use-cases/list-products-use-case';
import {
  IMAGE_URL_BUILDER,
  type ImageUrlBuilder,
} from '../domain/ports/image-url-builder';
import {
  PRODUCT_REPOSITORY,
  type ProductRepository,
} from '../domain/ports/product-repository';
import { ProductsController } from './http/products.controller';
import { CdnImageUrlBuilder } from './images/cdn-image-url-builder';
import { PrismaProductRepository } from './persistence/prisma-product-repository';

@Module({
  controllers: [ProductsController],
  providers: [
    { provide: PRODUCT_REPOSITORY, useClass: PrismaProductRepository },
    { provide: IMAGE_URL_BUILDER, useClass: CdnImageUrlBuilder },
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
  ],
  exports: [PRODUCT_REPOSITORY, IMAGE_URL_BUILDER],
})
export class ProductsModule {}
