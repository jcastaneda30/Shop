import { requestFingerprint } from './request-fingerprint';

const request = {
  productId: 'p1',
  quantity: 2,
  customerId: 'c1',
  installments: 1,
  shippingAddress: {
    city: 'Cali',
    recipientName: 'Jane',
    addressLine2: undefined,
  },
};

describe('requestFingerprint', () => {
  it('is a SHA-256 hex that ignores key order and missing optional fields', () => {
    const reordered = {
      installments: 1,
      shippingAddress: {
        recipientName: 'Jane',
        city: 'Cali',
        addressLine2: null,
      },
      customerId: 'c1',
      quantity: 2,
      productId: 'p1',
    };

    expect(requestFingerprint(request)).toMatch(/^[0-9a-f]{64}$/);
    expect(requestFingerprint(reordered)).toBe(requestFingerprint(request));
  });

  it('changes when the purchase changes', () => {
    expect(requestFingerprint({ ...request, quantity: 3 })).not.toBe(
      requestFingerprint(request),
    );
  });
});
