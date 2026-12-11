import {
  isApiErrorBody,
  isCheckoutConfig,
  isCustomer,
  isDelivery,
  isProduct,
  isProductPage,
  isQuote,
  isTransaction,
} from './apiGuards';
import {
  approvedTransactionFixture,
  checkoutConfigFixture,
  customerFixture,
  declinedTransactionFixture,
  deliveryFixture,
  insufficientStockErrorFixture,
  pendingTransactionFixture,
  productFixture,
  productNotFoundErrorFixture,
  productPageFixture,
  quoteFixture,
} from './fixtures';

function without(value: object, key: string): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...value };
  delete copy[key];
  return copy;
}

function withField(value: object, key: string, fieldValue: unknown): Record<string, unknown> {
  return { ...value, [key]: fieldValue };
}

describe('isProductPage', () => {
  it('accepts the contract fixture', () => {
    expect(isProductPage(productPageFixture)).toBe(true);
  });

  it('accepts an item without a main image', () => {
    const page = { ...productPageFixture, items: [{ ...productPageFixture.items[0], mainImage: null }] };
    expect(isProductPage(page)).toBe(true);
  });

  it('accepts an empty page', () => {
    expect(isProductPage({ ...productPageFixture, items: [], totalItems: 0 })).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'products'],
    ['items missing', without(productPageFixture, 'items')],
    ['items not an array', withField(productPageFixture, 'items', {})],
    ['page as a string', withField(productPageFixture, 'page', '1')],
    ['totalPages missing', without(productPageFixture, 'totalPages')],
    ['an item without a name', { ...productPageFixture, items: [without(productPageFixture.items[0], 'name')] }],
    [
      'an item with a broken image',
      { ...productPageFixture, items: [withField(productPageFixture.items[0], 'mainImage', { url: 'x' })] },
    ],
  ])('rejects %s', (_label, value) => {
    expect(isProductPage(value)).toBe(false);
  });
});

describe('isProduct', () => {
  it('accepts the contract fixture', () => {
    expect(isProduct(productFixture)).toBe(true);
  });

  it.each([
    ['description missing', without(productFixture, 'description')],
    ['stock as a string', withField(productFixture, 'stock', '12')],
    ['another currency', withField(productFixture, 'currency', 'USD')],
    ['images not an array', withField(productFixture, 'images', null)],
    ['an image without width', withField(productFixture, 'images', [without(productFixture.images[0], 'width')])],
    ['a non-integer price', withField(productFixture, 'priceInCents', 10.5)],
  ])('rejects %s', (_label, value) => {
    expect(isProduct(value)).toBe(false);
  });
});

describe('isQuote', () => {
  it('accepts the contract fixture', () => {
    expect(isQuote(quoteFixture)).toBe(true);
  });

  it.each([
    ['totalInCents missing', without(quoteFixture, 'totalInCents')],
    ['productId as a number', withField(quoteFixture, 'productId', 1)],
    ['another currency', withField(quoteFixture, 'currency', 'USD')],
  ])('rejects %s', (_label, value) => {
    expect(isQuote(value)).toBe(false);
  });
});

describe('isCheckoutConfig', () => {
  it('accepts the contract fixture', () => {
    expect(isCheckoutConfig(checkoutConfigFixture)).toBe(true);
  });

  it.each([
    ['publicKey missing', without(checkoutConfigFixture, 'publicKey')],
    ['tokenizationKey missing', without(checkoutConfigFixture, 'tokenizationKey')],
    ['acceptance missing', without(checkoutConfigFixture, 'acceptance')],
    [
      'a document without permalink',
      withField(checkoutConfigFixture, 'acceptance', {
        ...checkoutConfigFixture.acceptance,
        personalDataAuth: { acceptanceToken: 'token' },
      }),
    ],
    ['baseFeeInCents as a string', withField(checkoutConfigFixture, 'baseFeeInCents', '300000')],
  ])('rejects %s', (_label, value) => {
    expect(isCheckoutConfig(value)).toBe(false);
  });
});

describe('isCustomer', () => {
  it('accepts the contract fixture', () => {
    expect(isCustomer(customerFixture)).toBe(true);
  });

  it.each([
    ['id missing', without(customerFixture, 'id')],
    ['phone as a number', withField(customerFixture, 'phone', 4567)],
  ])('rejects %s', (_label, value) => {
    expect(isCustomer(value)).toBe(false);
  });
});

describe('isTransaction', () => {
  it.each([
    ['pending', pendingTransactionFixture],
    ['approved', approvedTransactionFixture],
    ['declined', declinedTransactionFixture],
  ])('accepts the %s fixture', (_label, value) => {
    expect(isTransaction(value)).toBe(true);
  });

  it.each([
    ['an unknown status', withField(pendingTransactionFixture, 'status', 'PAID')],
    ['reference missing', without(pendingTransactionFixture, 'reference')],
    ['statusMessage as a number', withField(pendingTransactionFixture, 'statusMessage', 1)],
    ['deliveryId missing', without(pendingTransactionFixture, 'deliveryId')],
    ['totalInCents as a string', withField(pendingTransactionFixture, 'totalInCents', '1')],
  ])('rejects %s', (_label, value) => {
    expect(isTransaction(value)).toBe(false);
  });
});

describe('isDelivery', () => {
  it('accepts the contract fixture', () => {
    expect(isDelivery(deliveryFixture)).toBe(true);
  });

  it.each([
    ['an unknown status', withField(deliveryFixture, 'status', 'LOST')],
    ['city missing', without(deliveryFixture, 'city')],
    ['postalCode as a number', withField(deliveryFixture, 'postalCode', 50021)],
  ])('rejects %s', (_label, value) => {
    expect(isDelivery(value)).toBe(false);
  });
});

describe('isApiErrorBody', () => {
  it.each([
    ['with details', insufficientStockErrorFixture],
    ['without details', productNotFoundErrorFixture],
  ])('accepts an error %s', (_label, value) => {
    expect(isApiErrorBody(value)).toBe(true);
  });

  it.each([
    ['code missing', without(insufficientStockErrorFixture, 'code')],
    ['statusCode as a string', withField(insufficientStockErrorFixture, 'statusCode', '409')],
    ['details as an array', withField(insufficientStockErrorFixture, 'details', [])],
    ['an html page', '<html></html>'],
  ])('rejects %s', (_label, value) => {
    expect(isApiErrorBody(value)).toBe(false);
  });
});
