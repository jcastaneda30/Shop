import { InMemoryProductRepository } from '../../../../test/support/in-memory-product-repository';
import { aProduct } from '../../../../test/support/product-fixtures';
import { ListProductsUseCase } from './list-products-use-case';

const urlBuilder = { build: (key: string) => `https://cdn.test/${key}` };

const twentyProducts = () =>
  Array.from({ length: 20 }, (_, index) => {
    const number = String(index + 1).padStart(2, '0');
    return aProduct({ id: `id-${number}`, name: `Product ${number}` });
  });

describe('ListProductsUseCase', () => {
  const run = (
    repository: InMemoryProductRepository,
    page: number,
    search?: string,
  ) =>
    new ListProductsUseCase(repository, urlBuilder).execute({ page, search });

  it('returns pages of 15 with the totals', async () => {
    const repository = new InMemoryProductRepository(twentyProducts());

    const first = await run(repository, 1);
    const second = await run(repository, 2);

    expect(first.ok && first.value).toMatchObject({
      page: 1,
      pageSize: 15,
      totalItems: 20,
      totalPages: 2,
    });
    expect(first.ok && first.value.items).toHaveLength(15);
    expect(second.ok && second.value.items.map((item) => item.name)).toEqual([
      'Product 16',
      'Product 17',
      'Product 18',
      'Product 19',
      'Product 20',
    ]);
  });

  it('returns an empty page past the end', async () => {
    const result = await run(
      new InMemoryProductRepository(twentyProducts()),
      3,
    );

    expect(result).toEqual({
      ok: true,
      value: {
        items: [],
        page: 3,
        pageSize: 15,
        totalItems: 20,
        totalPages: 2,
      },
    });
  });

  it('passes the search to the repository', async () => {
    const repository = new InMemoryProductRepository(twentyProducts());

    await run(repository, 1, 'headphones');

    expect(repository.lastPageQuery).toEqual({
      page: 1,
      pageSize: 15,
      search: 'headphones',
    });
  });

  it('builds the main image URL, or null without one', async () => {
    const repository = new InMemoryProductRepository([
      aProduct({ id: 'a', name: 'A' }),
      aProduct({ id: 'b', name: 'B', images: [] }),
    ]);

    const result = await run(repository, 1);

    expect(result.ok && result.value.items).toEqual([
      {
        id: 'a',
        name: 'A',
        priceInCents: 25000000,
        stock: 12,
        mainImage: {
          url: 'https://cdn.test/products/a/0.webp',
          altText: 'View 0',
          width: 800,
          height: 800,
          position: 0,
        },
      },
      {
        id: 'b',
        name: 'B',
        priceInCents: 25000000,
        stock: 12,
        mainImage: null,
      },
    ]);
  });
});
