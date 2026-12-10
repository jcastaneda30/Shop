import type { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { productRecord } from '../../../../test/support/product-records';
import { PrismaProductRepository } from './prisma-product-repository';

describe('PrismaProductRepository', () => {
  const findMany = jest.fn();
  const count = jest.fn();
  const prisma = {
    product: { findMany, count },
    $transaction: (operations: Promise<unknown>[]) => Promise.all(operations),
  } as unknown as PrismaService;
  const repository = new PrismaProductRepository(prisma);

  beforeEach(() => {
    findMany.mockResolvedValue([productRecord()]);
    count.mockResolvedValue(16);
  });

  it('pages active products by name with their main image', async () => {
    const page = await repository.findPage({ page: 2, pageSize: 15 });

    expect(findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      skip: 15,
      take: 15,
      include: { images: { where: { position: 0 } } },
    });
    expect(count).toHaveBeenCalledWith({ where: { isActive: true } });
    expect(page.totalItems).toBe(16);
    expect(page.items[0].id).toBe('p1');
  });

  it('filters by a case-insensitive name search', async () => {
    await repository.findPage({ page: 1, pageSize: 15, search: 'head' });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          isActive: true,
          name: { contains: 'head', mode: 'insensitive' },
        },
      }),
    );
  });

  it('escapes LIKE wildcards so the search is literal', async () => {
    await repository.findPage({ page: 1, pageSize: 15, search: '50%_off\\' });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          isActive: true,
          name: { contains: '50\\%\\_off\\\\', mode: 'insensitive' },
        },
      }),
    );
  });
});
