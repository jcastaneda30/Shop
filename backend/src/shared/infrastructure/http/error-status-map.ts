import { HttpStatus } from '@nestjs/common';

/**
 * The only place where an error code meets an HTTP status.
 * Codes that reach HTTP are listed in the API contract.
 */
export const ERROR_STATUS: Record<string, HttpStatus> = {
  VALIDATION_ERROR: HttpStatus.BAD_REQUEST,
  IDEMPOTENCY_KEY_REQUIRED: HttpStatus.BAD_REQUEST,
  // Domain-level twin of VALIDATION_ERROR; the DTO normally rejects it first.
  INVALID_QUANTITY: HttpStatus.BAD_REQUEST,
  INVALID_CUSTOMER: HttpStatus.BAD_REQUEST,
  INVALID_SHIPPING_ADDRESS: HttpStatus.BAD_REQUEST,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  PRODUCT_NOT_FOUND: HttpStatus.NOT_FOUND,
  CUSTOMER_NOT_FOUND: HttpStatus.NOT_FOUND,
  TRANSACTION_NOT_FOUND: HttpStatus.NOT_FOUND,
  DELIVERY_NOT_FOUND: HttpStatus.NOT_FOUND,
  INSUFFICIENT_STOCK: HttpStatus.CONFLICT,
  IDEMPOTENCY_KEY_REUSED: HttpStatus.CONFLICT,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  PAYMENT_GATEWAY_UNAVAILABLE: HttpStatus.BAD_GATEWAY,
  INTERNAL_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
};

const ERROR_MESSAGE: Record<string, string> = {
  INVALID_QUANTITY: 'The quantity is invalid.',
  INVALID_CUSTOMER: 'The customer data is invalid.',
  INVALID_SHIPPING_ADDRESS: 'The shipping address is invalid.',
  VALIDATION_ERROR: 'The request is invalid.',
  IDEMPOTENCY_KEY_REQUIRED:
    'A valid Idempotency-Key header (UUID v4) is required.',
  NOT_FOUND: 'The resource does not exist.',
  PRODUCT_NOT_FOUND: 'The product does not exist.',
  CUSTOMER_NOT_FOUND: 'The customer does not exist.',
  TRANSACTION_NOT_FOUND: 'The transaction does not exist.',
  DELIVERY_NOT_FOUND: 'The delivery does not exist.',
  INSUFFICIENT_STOCK: 'There are not enough units in stock.',
  IDEMPOTENCY_KEY_REUSED:
    'The Idempotency-Key was already used with a different request.',
  RATE_LIMITED: 'Too many requests.',
  PAYMENT_GATEWAY_UNAVAILABLE: 'The payment gateway did not answer.',
  INTERNAL_ERROR: 'Unexpected error.',
};

export const statusForCode = (code: string): HttpStatus =>
  ERROR_STATUS[code] ?? HttpStatus.INTERNAL_SERVER_ERROR;

export const messageForCode = (code: string): string =>
  ERROR_MESSAGE[code] ?? ERROR_MESSAGE.INTERNAL_ERROR;
