// How to treat an error of POST /transactions, by its code.
// - settled: the backend rejected it and stored nothing, so the attempt is over (new key, new token).
// - in-progress: a transaction already exists for this key with a different body; keep the key.
// - retryable: the outcome is unknown (network, 5xx, 429, unknown codes), so a retry must send the
//   same Idempotency-Key and the same token.
export type PaymentErrorClass = 'settled' | 'in-progress' | 'retryable';

const SETTLED_CODES = [
  'VALIDATION_ERROR',
  'IDEMPOTENCY_KEY_REQUIRED',
  'PRODUCT_NOT_FOUND',
  'CUSTOMER_NOT_FOUND',
  'INSUFFICIENT_STOCK',
];

export const PAYMENT_IN_PROGRESS_MESSAGE =
  'A payment for this purchase is already in progress. Please wait a moment before trying again.';

export function classifyPaymentError(code: string): PaymentErrorClass {
  if (code === 'IDEMPOTENCY_KEY_REUSED') return 'in-progress';
  return SETTLED_CODES.includes(code) ? 'settled' : 'retryable';
}
