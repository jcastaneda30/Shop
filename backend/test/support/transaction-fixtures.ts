import {
  Transaction,
  type NewTransactionProps,
} from '../../src/transactions/domain/entities/transaction';
import { ShippingAddress } from '../../src/transactions/domain/value-objects/shipping-address';

export const SHIPPING_ADDRESS = {
  recipientName: 'Jane Doe',
  recipientPhone: '+573001234567',
  addressLine1: 'Calle 123 # 45-67',
  addressLine2: 'Apto 301',
  city: 'Medellín',
  region: 'Antioquia',
  postalCode: '050021',
  country: 'CO',
};

export function aShippingAddress(): ShippingAddress {
  const address = ShippingAddress.create(SHIPPING_ADDRESS);
  if (!address.ok) throw new Error('invalid address fixture');
  return address.value;
}

/** A valid PENDING transaction: 2 units of 25 000 000 plus 300 000 and 1 000 000 in fees. */
export function aPendingTransaction(
  overrides: Partial<NewTransactionProps> = {},
): Transaction {
  const result = Transaction.createPending({
    id: 'a1b2c3d4-0000-4000-8000-000000000001',
    reference: 'TX-20261210-AAAAAAAAAAAA',
    idempotencyKey: 'a1b2c3d4-0000-4000-8000-0000000000aa',
    requestFingerprint: 'f'.repeat(64),
    customerId: '0b8e7d0c-1b0e-4a8e-9a43-55f8c3f7a001',
    productId: '6f1c1f9e-6f5e-4a51-9a59-000000000001',
    quantity: 2,
    unitPriceInCents: 25000000,
    productAmountInCents: 50000000,
    baseFeeInCents: 300000,
    deliveryFeeInCents: 1000000,
    totalInCents: 51300000,
    currency: 'COP',
    shippingAddress: aShippingAddress(),
    expiresAt: new Date('2026-12-10T10:15:00Z'),
    createdAt: new Date('2026-12-10T10:00:00Z'),
    ...overrides,
  });
  if (!result.ok) throw new Error(result.error.reason);
  return result.value;
}
