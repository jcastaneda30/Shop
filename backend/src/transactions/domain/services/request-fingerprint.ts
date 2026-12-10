import { createHash } from 'node:crypto';

export type FingerprintedRequest = {
  productId: string;
  quantity: number;
  customerId: string;
  installments: number;
  shippingAddress: Record<string, string | null | undefined>;
};

const canonical = (value: unknown): unknown => {
  if (value === undefined) return null;
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, canonical((value as Record<string, unknown>)[key])]),
  );
};

/**
 * SHA-256 of the purchase a request describes, used to tell a replay from a
 * reused Idempotency-Key. Card and acceptance tokens are left out on purpose:
 * a retry after a page refresh carries new ones for the same purchase.
 */
export function requestFingerprint(request: FingerprintedRequest): string {
  const { productId, quantity, customerId, installments, shippingAddress } =
    request;
  const normalized = canonical({
    productId,
    quantity,
    customerId,
    installments,
    shippingAddress,
  });
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}
