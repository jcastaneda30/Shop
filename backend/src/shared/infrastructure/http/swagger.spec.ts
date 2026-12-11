import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import type { App } from 'supertest/types';
import { GetCheckoutConfigUseCase } from '../../../checkout/application/use-cases/get-checkout-config-use-case';
import { CheckoutController } from '../../../checkout/infrastructure/http/checkout.controller';
import { configureApp } from '../../../configure-app';
import { GetCustomerUseCase } from '../../../customers/application/use-cases/get-customer-use-case';
import { RegisterCustomerUseCase } from '../../../customers/application/use-cases/register-customer-use-case';
import { CustomersController } from '../../../customers/infrastructure/http/customers.controller';
import { GetDeliveryUseCase } from '../../../deliveries/application/use-cases/get-delivery-use-case';
import { DeliveriesController } from '../../../deliveries/infrastructure/http/deliveries.controller';
import { HealthController } from '../../../health/health.controller';
import { GetProductUseCase } from '../../../products/application/use-cases/get-product-use-case';
import { ListProductsUseCase } from '../../../products/application/use-cases/list-products-use-case';
import { QuotePurchaseUseCase } from '../../../products/application/use-cases/quote-purchase-use-case';
import { ProductsController } from '../../../products/infrastructure/http/products.controller';
import { CreateAndPayTransactionUseCase } from '../../../transactions/application/use-cases/create-and-pay-transaction-use-case';
import { GetTransactionUseCase } from '../../../transactions/application/use-cases/get-transaction-use-case';
import { TransactionsController } from '../../../transactions/infrastructure/http/transactions.controller';
import type { AppConfig } from '../config/app-config';
import { buildOpenApiDocument } from './swagger';

const useCases = [
  GetCheckoutConfigUseCase,
  RegisterCustomerUseCase,
  GetCustomerUseCase,
  GetDeliveryUseCase,
  ListProductsUseCase,
  GetProductUseCase,
  QuotePurchaseUseCase,
  CreateAndPayTransactionUseCase,
  GetTransactionUseCase,
];

describe('Swagger', () => {
  let app: INestApplication<App>;
  let document: OpenAPIObject;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        HealthController,
        CheckoutController,
        CustomersController,
        DeliveriesController,
        ProductsController,
        TransactionsController,
      ],
      providers: useCases.map((useCase) => ({
        provide: useCase,
        useValue: { execute: jest.fn() },
      })),
    }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app, { corsOrigin: 'http://localhost:5173' } as AppConfig);
    await app.init();
    document = buildOpenApiDocument(app);
  });

  afterAll(() => app.close());

  it('documents every route of the API', () => {
    expect(Object.keys(document.paths).sort()).toEqual(
      [
        '/health',
        '/checkout/config',
        '/products',
        '/products/{id}',
        '/products/{id}/quote',
        '/customers',
        '/customers/{id}',
        '/transactions',
        '/transactions/{id}',
        '/transactions/{id}/delivery',
        '/deliveries/{id}',
      ].sort(),
    );
  });

  it('serves the UI at /docs and the document at /docs-json', async () => {
    const ui = await request(app.getHttpServer()).get('/docs').expect(200);
    expect(ui.headers['content-type']).toMatch(/text\/html/);

    const json = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    expect(Object.keys((json.body as OpenAPIObject).paths).sort()).toEqual(
      Object.keys(document.paths).sort(),
    );
  });

  it('keeps the strict CSP outside /docs', async () => {
    const response = await request(app.getHttpServer()).get('/health');
    const csp = String(response.headers['content-security-policy']);
    expect(csp.split(';')).toContain("script-src 'self'");
  });

  it('loads the Swagger UI without inline scripts, so the strict CSP also fits /docs', async () => {
    const ui = await request(app.getHttpServer()).get('/docs');
    const scripts = [
      ...ui.text.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g),
    ];
    expect(scripts.length).toBeGreaterThan(0);
    for (const [, attributes, body] of scripts) {
      expect(attributes).toMatch(/src=/);
      expect(body.trim()).toBe('');
    }
    // The browser resolves the relative sources against /docs.
    for (const [, source] of ui.text.matchAll(
      /<script src=["']([^"']+)["']/g,
    )) {
      await request(app.getHttpServer())
        .get(new URL(source, 'http://localhost/docs').pathname)
        .expect(200);
    }
  });

  const operation = (method: 'get' | 'post', path: string) => {
    const found = document.paths[path]?.[method];
    if (!found) throw new Error(`${method.toUpperCase()} ${path} is missing`);
    return found;
  };

  it.each([
    ['get', '/health', ['200']],
    ['get', '/checkout/config', ['200', '502']],
    ['get', '/products', ['200', '400']],
    ['get', '/products/{id}', ['200', '400', '404']],
    ['get', '/products/{id}/quote', ['200', '400', '404', '409']],
    ['post', '/customers', ['200', '201', '400']],
    ['get', '/customers/{id}', ['200', '400', '404']],
    ['post', '/transactions', ['200', '201', '400', '404', '409']],
    ['get', '/transactions/{id}', ['200', '400', '404']],
    ['get', '/transactions/{id}/delivery', ['200', '400', '404']],
    ['get', '/deliveries/{id}', ['200', '400', '404']],
  ] as const)('%s %s documents the statuses %j', (method, path, statuses) => {
    const { responses, tags } = operation(method, path);
    expect(Object.keys(responses).sort()).toEqual([...statuses]);
    expect(tags?.length).toBe(1);
    for (const status of statuses.filter((code) => Number(code) >= 400)) {
      expect(JSON.stringify(responses[status])).toContain(
        '#/components/schemas/ErrorResponseDto',
      );
    }
  });

  it('names the error codes of each error status', () => {
    const { responses } = operation('post', '/transactions');
    const conflict = JSON.stringify(responses['409']);
    expect(conflict).toContain('INSUFFICIENT_STOCK');
    expect(conflict).toContain('IDEMPOTENCY_KEY_REUSED');
    expect(JSON.stringify(responses['400'])).toContain(
      'IDEMPOTENCY_KEY_REQUIRED',
    );
  });

  it('requires the Idempotency-Key header on POST /transactions', () => {
    expect(operation('post', '/transactions').parameters).toContainEqual(
      expect.objectContaining({
        in: 'header',
        name: 'Idempotency-Key',
        required: true,
        schema: expect.objectContaining({ format: 'uuid' }) as unknown,
      }),
    );
  });

  it('documents every field of every schema', () => {
    const schemas = document.components?.schemas ?? {};
    expect(Object.keys(schemas).length).toBeGreaterThanOrEqual(16);
    for (const [name, schema] of Object.entries(schemas)) {
      const properties = 'properties' in schema ? schema.properties : {};
      expect([name, Object.keys(properties ?? {}).length > 0]).toEqual([
        name,
        true,
      ]);
    }
  });

  it('shows the transaction exactly as the API returns it', () => {
    const schema = document.components?.schemas?.TransactionResponseDto as {
      properties: Record<string, { nullable?: boolean }>;
    };
    expect(Object.keys(schema.properties).sort()).toEqual(
      [
        'id',
        'reference',
        'status',
        'statusMessage',
        'productId',
        'customerId',
        'quantity',
        'unitPriceInCents',
        'productAmountInCents',
        'baseFeeInCents',
        'deliveryFeeInCents',
        'totalInCents',
        'currency',
        'deliveryId',
        'createdAt',
        'finalizedAt',
      ].sort(),
    );
    expect(schema.properties.finalizedAt.nullable).toBe(true);
    expect(schema.properties.statusMessage.nullable).toBe(true);
  });
});
