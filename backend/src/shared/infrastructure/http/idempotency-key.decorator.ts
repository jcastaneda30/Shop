import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export const readIdempotencyKey = (
  _data: unknown,
  context: ExecutionContext,
): string | undefined => {
  const header = context.switchToHttp().getRequest<Request>().headers[
    'idempotency-key'
  ];
  return Array.isArray(header) ? header[0] : header;
};

/** Reads the `Idempotency-Key` header. Pair it with `IdempotencyKeyPipe`. */
export const IdempotencyKey = createParamDecorator(readIdempotencyKey);
