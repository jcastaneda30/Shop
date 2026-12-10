import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { Product } from '../../domain/entities/product';
import type {
  ProductPageQuery,
  ProductRepository,
} from '../../domain/ports/product-repository';
import { ProductMapper } from './product-mapper';

// Prisma passes `contains` to ILIKE as is, so %, _ and \ would act as
// wildcards. Escaping them keeps the search literal.
const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(
    query: ProductPageQuery,
  ): Promise<{ items: Product[]; totalItems: number }> {
    const where: Prisma.ProductWhereInput = {
      isActive: true,
      ...(query.search && {
        name: { contains: escapeLike(query.search), mode: 'insensitive' },
      }),
    };
    const [records, totalItems] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { images: { where: { position: 0 } } },
      }),
      this.prisma.product.count({ where }),
    ]);
    return {
      items: records.map((record) => ProductMapper.toDomain(record)),
      totalItems,
    };
  }

  async findById(id: string): Promise<Product | null> {
    const record = await this.prisma.product.findFirst({
      where: { id, isActive: true },
      include: { images: { orderBy: { position: 'asc' } } },
    });
    return record && ProductMapper.toDomain(record);
  }
}
