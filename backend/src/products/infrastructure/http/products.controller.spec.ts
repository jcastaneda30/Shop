import { HttpException } from '@nestjs/common';
import { err, ok } from '../../../shared/domain/result';
import type { GetProductUseCase } from '../../application/use-cases/get-product-use-case';
import type { ListProductsUseCase } from '../../application/use-cases/list-products-use-case';
import { ProductsController } from './products.controller';

describe('ProductsController', () => {
  const listProducts = { execute: jest.fn() };
  const getProduct = { execute: jest.fn() };
  const controller = new ProductsController(
    listProducts as unknown as ListProductsUseCase,
    getProduct as unknown as GetProductUseCase,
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

  it('GET /products/:id returns the product', async () => {
    const product = {
      id: 'p1',
      name: 'A',
      description: 'D',
      priceInCents: 1,
      stock: 2,
      currency: 'COP',
      images: [],
    };
    getProduct.execute.mockResolvedValue(ok(product));

    expect(await controller.get('p1')).toEqual(product);
    expect(getProduct.execute).toHaveBeenCalledWith({ productId: 'p1' });
  });

  it('GET /products/:id answers 404 PRODUCT_NOT_FOUND', async () => {
    getProduct.execute.mockResolvedValue(
      err({ code: 'PRODUCT_NOT_FOUND', productId: 'p1' }),
    );

    await expect(controller.get('p1')).rejects.toMatchObject({
      status: 404,
      response: { code: 'PRODUCT_NOT_FOUND' },
    } as Partial<HttpException>);
  });
});
