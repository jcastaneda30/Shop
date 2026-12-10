import { ok } from '../../../shared/domain/result';
import type { ListProductsUseCase } from '../../application/use-cases/list-products-use-case';
import { ProductsController } from './products.controller';

describe('ProductsController', () => {
  const listProducts = { execute: jest.fn() };
  const controller = new ProductsController(
    listProducts as unknown as ListProductsUseCase,
  );

  it('GET /products maps the query to the input and the output to the response', async () => {
    const image = {
      url: 'u',
      altText: 'a',
      width: 800,
      height: 800,
      position: 0,
    };
    listProducts.execute.mockResolvedValue(
      ok({
        items: [
          { id: 'p1', name: 'A', priceInCents: 1, stock: 2, mainImage: image },
        ],
        page: 2,
        pageSize: 15,
        totalItems: 16,
        totalPages: 2,
      }),
    );

    const response = await controller.list({ page: 2, search: 'a' });

    expect(listProducts.execute).toHaveBeenCalledWith({ page: 2, search: 'a' });
    expect(response).toEqual({
      items: [
        { id: 'p1', name: 'A', priceInCents: 1, stock: 2, mainImage: image },
      ],
      page: 2,
      pageSize: 15,
      totalItems: 16,
      totalPages: 2,
    });
  });
});
