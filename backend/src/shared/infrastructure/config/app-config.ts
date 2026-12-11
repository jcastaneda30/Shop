import { resolveDatabaseUrl } from './database-url';

export const APP_CONFIG = Symbol('AppConfig');

export type AppConfig = {
  port: number;
  databaseUrl: string;
  corsOrigin: string;
  paymentGateway: {
    baseUrl: string;
    publicKey: string;
    privateKey: string;
    integritySecret: string;
    eventsSecret: string;
  };
  fees: { baseFeeInCents: number; deliveryFeeInCents: number };
  transactionTtlMinutes: number;
  stockReleaseIntervalMs: number;
  imagesBaseUrl: string;
  aws: {
    region: string;
    endpointUrl: string | undefined;
    paymentEventsQueueUrl: string | undefined;
  };
};

type Env = Record<string, string | undefined>;

/**
 * Reads and validates the configuration from the environment. Every problem
 * is collected first, so a broken deployment reports all of them at once.
 */
export function loadAppConfig(env: Env): AppConfig {
  const problems: string[] = [];

  const required = (name: string): string => {
    const value = env[name]?.trim();
    if (!value) {
      problems.push(`${name} is required`);
      return '';
    }
    return value;
  };

  const optional = (name: string): string | undefined =>
    env[name]?.trim() || undefined;

  const url = (name: string, value: string | undefined): void => {
    if (value === undefined || value === '') return;
    if (!URL.canParse(value)) problems.push(`${name} must be a valid URL`);
  };

  const integer = (name: string, min: number, fallback?: number): number => {
    const raw = env[name]?.trim();
    if (!raw) {
      if (fallback !== undefined) return fallback;
      problems.push(`${name} is required`);
      return 0;
    }
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min) {
      problems.push(`${name} must be an integer >= ${min}`);
    }
    return value;
  };

  const databaseUrl = resolveDatabaseUrl(env, 'node-pg') ?? '';
  if (!databaseUrl) {
    problems.push(
      'DATABASE_URL (or DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_NAME) is required',
    );
  }
  const corsOrigin = required('CORS_ORIGIN');
  const baseUrl = required('PAYMENT_GATEWAY_BASE_URL');
  url('PAYMENT_GATEWAY_BASE_URL', baseUrl);
  // Guards against charging real cards by mistake: only the sandbox is allowed.
  if (baseUrl && !baseUrl.toLowerCase().includes('sandbox')) {
    problems.push('PAYMENT_GATEWAY_BASE_URL must point to the sandbox');
  }
  const paymentGateway = {
    baseUrl,
    publicKey: required('PAYMENT_GATEWAY_PUBLIC_KEY'),
    privateKey: required('PAYMENT_GATEWAY_PRIVATE_KEY'),
    integritySecret: required('PAYMENT_GATEWAY_INTEGRITY_SECRET'),
    eventsSecret: required('PAYMENT_GATEWAY_EVENTS_SECRET'),
  };
  const fees = {
    baseFeeInCents: integer('BASE_FEE_IN_CENTS', 0),
    deliveryFeeInCents: integer('DELIVERY_FEE_IN_CENTS', 0),
  };
  const port = integer('PORT', 1, 3000);
  const transactionTtlMinutes = integer('TRANSACTION_TTL_MINUTES', 1, 15);
  const stockReleaseIntervalMs = integer('STOCK_RELEASE_INTERVAL_MS', 1, 1000);
  const imagesBaseUrl = required('IMAGES_BASE_URL');
  url('IMAGES_BASE_URL', imagesBaseUrl);
  const region = required('AWS_REGION');
  const endpointUrl = optional('AWS_ENDPOINT_URL');
  url('AWS_ENDPOINT_URL', endpointUrl);
  const paymentEventsQueueUrl = optional('PAYMENT_EVENTS_QUEUE_URL');
  url('PAYMENT_EVENTS_QUEUE_URL', paymentEventsQueueUrl);

  if (problems.length > 0) {
    throw new Error(`Invalid configuration:\n- ${problems.join('\n- ')}`);
  }

  return {
    port,
    databaseUrl,
    corsOrigin,
    paymentGateway,
    fees,
    transactionTtlMinutes,
    stockReleaseIntervalMs,
    imagesBaseUrl,
    aws: { region, endpointUrl, paymentEventsQueueUrl },
  };
}
