import { ExecutionContext, HttpException } from '@nestjs/common';
import { readIdempotencyKey } from './idempotency-key.decorator';
import { IdempotencyKeyPipe } from './idempotency-key.pipe';

describe('Idempotency-Key', () => {
  const pipe = new IdempotencyKeyPipe();
  const key = '0b8e7d0c-1b0e-4a8e-9a43-55f8c3f7a001';

  it('reads the header from the request', () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: { 'idempotency-key': key } }),
      }),
    } as ExecutionContext;

    expect(readIdempotencyKey(undefined, context)).toBe(key);
  });

  it('accepts a UUID v4', () => {
    expect(pipe.transform(key)).toBe(key);
  });

  it.each([
    undefined,
    '',
    'not-a-uuid',
    '0b8e7d0c-1b0e-1a8e-9a43-55f8c3f7a001',
  ])('rejects %p with IDEMPOTENCY_KEY_REQUIRED', (value) => {
    expect(() => pipe.transform(value)).toThrow(HttpException);
    try {
      pipe.transform(value);
    } catch (error) {
      expect((error as HttpException).getResponse()).toMatchObject({
        statusCode: 400,
        code: 'IDEMPOTENCY_KEY_REQUIRED',
      });
    }
  });
});
