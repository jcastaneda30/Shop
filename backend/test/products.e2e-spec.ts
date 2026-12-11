import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './support/create-test-app';

type ProductList = {
  items: { name: string; mainImage: { url: string } | null }[];
  page: number;
  totalItems: number;
  totalPages: number;
};

describe('Products (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const list = (query: string) =>
    request(app.getHttpServer()).get(`/products${query}`);

  it('GET /products returns the first page of 15', async () => {
    const response = await list('').expect(200);
    const body = response.body as ProductList;

    expect(body).toMatchObject({
      page: 1,
      pageSize: 15,
      totalItems: 20,
      totalPages: 2,
    });
    expect(body.items).toHaveLength(15);
    expect(body.items[0].mainImage?.url).toMatch(/\/products\/.+\/0\.webp$/);
  });

  it('?page=2 returns the last 5', async () => {
    const response = await list('?page=2').expect(200);

    expect((response.body as ProductList).items).toHaveLength(5);
  });

  it('?search finds names case-insensitively', async () => {
    const response = await list('?search=HEAD').expect(200);

    expect(
      (response.body as ProductList).items.map((item) => item.name),
    ).toEqual(['Wireless Headphones']);
  });

  it.each(['zzz', '%', '_'])(
    '?search=%s matches literally and finds nothing',
    async (search) => {
      const response = await list(
        `?search=${encodeURIComponent(search)}`,
      ).expect(200);

      expect((response.body as ProductList).items).toEqual([]);
    },
  );

  it.each(['?page=0', '?page=abc', '?other=1'])(
    '%s returns 400 VALIDATION_ERROR',
    async (query) => {
      const response = await list(query).expect(400);

      expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    },
  );

  describe('GET /products/:id', () => {
    const headphonesId = '6f1c1f9e-6f5e-4a51-9a59-000000000001';

    it('returns the product with its images in order', async () => {
      const response = await request(app.getHttpServer())
        .get(`/products/${headphonesId}`)
        .expect(200);

      expect(response.body).toMatchObject({
        id: headphonesId,
        name: 'Wireless Headphones',
        currency: 'COP',
      });
      const images = (response.body as { images: { position: number }[] })
        .images;
      expect(images.map((image) => image.position)).toEqual([0, 1, 2]);
    });

    it('returns 404 PRODUCT_NOT_FOUND for an unknown id', async () => {
      const response = await request(app.getHttpServer())
        .get('/products/0b8e7d0c-1b0e-4a8e-9a43-55f8c3f7a001')
        .expect(404);

      expect(response.body).toMatchObject({ code: 'PRODUCT_NOT_FOUND' });
    });

    it('returns 400 VALIDATION_ERROR for a malformed id', async () => {
      const response = await request(app.getHttpServer())
        .get('/products/not-a-uuid')
        .expect(400);

      expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    });
  });

  describe('GET /products/:id/quote', () => {
    const headphonesId = '6f1c1f9e-6f5e-4a51-9a59-000000000001';
    const webcamWithoutStockId = '6f1c1f9e-6f5e-4a51-9a59-000000000007';
    const quote = (id: string, query: string) =>
      request(app.getHttpServer()).get(`/products/${id}/quote${query}`);

    it('calculates the total from the stored price and the configured fees, without touching the stock', async () => {
      const stockBefore = await request(app.getHttpServer()).get(
        `/products/${headphonesId}`,
      );

      const response = await quote(headphonesId, '?quantity=2').expect(200);

      const unitPrice = 25000000;
      const baseFee = Number(process.env.BASE_FEE_IN_CENTS);
      const deliveryFee = Number(process.env.DELIVERY_FEE_IN_CENTS);
      expect(response.body).toEqual({
        productId: headphonesId,
        quantity: 2,
        availableStock: 12,
        unitPriceInCents: unitPrice,
        productAmountInCents: unitPrice * 2,
        baseFeeInCents: baseFee,
        deliveryFeeInCents: deliveryFee,
        totalInCents: unitPrice * 2 + baseFee + deliveryFee,
        currency: 'COP',
      });
      const stockAfter = await request(app.getHttpServer()).get(
        `/products/${headphonesId}`,
      );
      expect((stockAfter.body as { stock: number }).stock).toBe(
        (stockBefore.body as { stock: number }).stock,
      );
    });

    it('returns 409 INSUFFICIENT_STOCK for a product without stock', async () => {
      const response = await quote(webcamWithoutStockId, '?quantity=1').expect(
        409,
      );

      expect(response.body).toMatchObject({
        code: 'INSUFFICIENT_STOCK',
        details: { availableStock: 0 },
      });
    });

    it.each(['', '?quantity=0', '?quantity=11', '?quantity=1&totalInCents=1'])(
      'returns 400 VALIDATION_ERROR for %p',
      async (query) => {
        const response = await quote(headphonesId, query).expect(400);

        expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
      },
    );
  });
});
