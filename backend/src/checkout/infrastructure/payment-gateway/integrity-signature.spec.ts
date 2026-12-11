import { IntegritySignature } from './integrity-signature';

describe('IntegritySignature', () => {
  it('is the hex SHA-256 of reference, amount in cents, currency and secret, without separators', () => {
    expect(
      IntegritySignature.sign(
        'sk8-438k4-xmxm392-sn2m2',
        4990000,
        'COP',
        'test_integrity_secret',
      ),
    ).toBe('c0d2f8c9c84661145092d81f6eac8d63db4f4f69ec5cee273a798c447986e28d');
  });
});
