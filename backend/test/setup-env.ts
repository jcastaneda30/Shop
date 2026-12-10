import 'dotenv/config';

// E2E tests always run against the test database, never the development one.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://shop:shop@localhost:5433/shop_test';
// The SQS consumer only starts in the tests that ask for it.
delete process.env.PAYMENT_EVENTS_QUEUE_URL;
