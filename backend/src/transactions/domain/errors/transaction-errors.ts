export type InvalidTransaction = {
  code: 'INVALID_TRANSACTION';
  reason: string;
};
export type InvalidShippingAddress = {
  code: 'INVALID_SHIPPING_ADDRESS';
  field: string;
};
export type TransactionNotFound = {
  code: 'TRANSACTION_NOT_FOUND';
  transactionId: string;
};
export type TransactionAlreadyFinalized = {
  code: 'TRANSACTION_ALREADY_FINALIZED';
  transactionId: string;
};
/** `transactionId` is the transaction that already owns the key, so the client can follow it instead of paying again. */
export type IdempotencyKeyReused = {
  code: 'IDEMPOTENCY_KEY_REUSED';
  transactionId: string;
};
/** Internal: a concurrent request with the same Idempotency-Key won the insert. */
export type DuplicateIdempotencyKey = { code: 'DUPLICATE_IDEMPOTENCY_KEY' };
/** A payment event that is not valid JSON, has an unexpected shape or a checksum that does not match. */
export type InvalidPaymentEvent = {
  code: 'INVALID_PAYMENT_EVENT';
  reason: string;
};
