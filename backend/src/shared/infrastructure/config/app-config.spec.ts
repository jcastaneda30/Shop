import { loadAppConfig } from './app-config';

const validEnv = {
  PORT: '3000',
  DATABASE_URL: 'postgresql://shop:shop@localhost:5433/shop',
  CORS_ORIGIN: 'http://localhost:5173',
  PAYMENT_GATEWAY_BASE_URL: 'https://api-sandbox.example.com/v1',
  PAYMENT_GATEWAY_PUBLIC_KEY: 'pub_test_1',
  PAYMENT_GATEWAY_PRIVATE_KEY: 'prv_test_1',
  PAYMENT_GATEWAY_INTEGRITY_SECRET: 'integrity',
  PAYMENT_GATEWAY_EVENTS_SECRET: 'events',
  BASE_FEE_IN_CENTS: '300000',
  DELIVERY_FEE_IN_CENTS: '1000000',
  IMAGES_BASE_URL: 'http://localhost:4566/product-images',
  AWS_REGION: 'us-east-1',
  PAYMENT_EVENTS_QUEUE_URL: 'http://localhost:4566/000000000000/payment-events',
};

describe('loadAppConfig', () => {
  it('returns a typed config with defaults when every variable is valid', () => {
    const config = loadAppConfig(validEnv);

    expect(config).toEqual({
      port: 3000,
      databaseUrl: validEnv.DATABASE_URL,
      corsOrigin: 'http://localhost:5173',
      paymentGateway: {
        baseUrl: validEnv.PAYMENT_GATEWAY_BASE_URL,
        publicKey: 'pub_test_1',
        privateKey: 'prv_test_1',
        integritySecret: 'integrity',
        eventsSecret: 'events',
      },
      fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1000000 },
      transactionTtlMinutes: 15,
      stockReleaseIntervalMs: 1000,
      imagesBaseUrl: validEnv.IMAGES_BASE_URL,
      aws: {
        region: 'us-east-1',
        endpointUrl: undefined,
        paymentEventsQueueUrl: validEnv.PAYMENT_EVENTS_QUEUE_URL,
      },
    });
  });

  it('lists every missing or invalid variable at once', () => {
    const env = {
      ...validEnv,
      DATABASE_URL: undefined,
      PAYMENT_GATEWAY_PRIVATE_KEY: '',
      BASE_FEE_IN_CENTS: '-1',
      DELIVERY_FEE_IN_CENTS: '1.5',
      IMAGES_BASE_URL: 'not a url',
    };

    expect(() => loadAppConfig(env)).toThrow(
      /DATABASE_URL[\s\S]*PAYMENT_GATEWAY_PRIVATE_KEY[\s\S]*BASE_FEE_IN_CENTS[\s\S]*DELIVERY_FEE_IN_CENTS[\s\S]*IMAGES_BASE_URL/,
    );
  });

  it('rejects a payment gateway URL that is not the sandbox', () => {
    expect(() =>
      loadAppConfig({
        ...validEnv,
        PAYMENT_GATEWAY_BASE_URL: 'https://production.example.com/v1',
      }),
    ).toThrow(/PAYMENT_GATEWAY_BASE_URL/);
  });

  it('makes the payment events queue optional', () => {
    const config = loadAppConfig({ ...validEnv, PAYMENT_EVENTS_QUEUE_URL: '' });

    expect(config.aws.paymentEventsQueueUrl).toBeUndefined();
  });

  it('builds databaseUrl from DB_* when DATABASE_URL is absent', () => {
    const config = loadAppConfig({
      ...validEnv,
      DATABASE_URL: undefined,
      DB_HOST: 'db.internal',
      DB_PORT: '5432',
      DB_USERNAME: 'shop',
      DB_PASSWORD: 'secret',
      DB_NAME: 'shop',
    });

    expect(config.databaseUrl).toBe(
      'postgresql://shop:secret@db.internal:5432/shop',
    );
  });

  it('reports a missing database configuration', () => {
    expect(() =>
      loadAppConfig({ ...validEnv, DATABASE_URL: undefined }),
    ).toThrow(
      'DATABASE_URL (or DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_NAME) is required',
    );
  });
});
