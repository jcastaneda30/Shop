import { HttpStatus } from '@nestjs/common';
import { statusForCode } from './error-status-map';

describe('statusForCode', () => {
  it.each([
    ['VALIDATION_ERROR', HttpStatus.BAD_REQUEST],
    ['IDEMPOTENCY_KEY_REQUIRED', HttpStatus.BAD_REQUEST],
    ['INVALID_QUANTITY', HttpStatus.BAD_REQUEST],
    ['INVALID_CUSTOMER', HttpStatus.BAD_REQUEST],
    ['INVALID_SHIPPING_ADDRESS', HttpStatus.BAD_REQUEST],
    ['PRODUCT_NOT_FOUND', HttpStatus.NOT_FOUND],
    ['CUSTOMER_NOT_FOUND', HttpStatus.NOT_FOUND],
    ['TRANSACTION_NOT_FOUND', HttpStatus.NOT_FOUND],
    ['DELIVERY_NOT_FOUND', HttpStatus.NOT_FOUND],
    ['INSUFFICIENT_STOCK', HttpStatus.CONFLICT],
    ['IDEMPOTENCY_KEY_REUSED', HttpStatus.CONFLICT],
    ['RATE_LIMITED', HttpStatus.TOO_MANY_REQUESTS],
    ['PAYMENT_GATEWAY_UNAVAILABLE', HttpStatus.BAD_GATEWAY],
    ['INTERNAL_ERROR', HttpStatus.INTERNAL_SERVER_ERROR],
  ])('maps %s to %i', (code, status) => {
    expect(statusForCode(code)).toBe(status);
  });

  it('maps an unknown code to 500', () => {
    expect(statusForCode('SOMETHING_ELSE')).toBe(
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  });
});
