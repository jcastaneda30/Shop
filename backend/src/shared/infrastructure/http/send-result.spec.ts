import { HttpException, HttpStatus } from '@nestjs/common';
import { err, ok } from '../../domain/result';
import { sendResult } from './send-result';

describe('sendResult', () => {
  it('returns the mapped response on success', () => {
    expect(sendResult(ok(2), (value) => ({ doubled: value * 2 }))).toEqual({
      doubled: 4,
    });
  });

  it('throws the contract error body on failure, with the extra fields as details', () => {
    const failure = err({ code: 'INSUFFICIENT_STOCK', availableStock: 2 });

    try {
      sendResult(failure, () => null);
      fail('sendResult should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      const exception = error as HttpException;
      expect(exception.getStatus()).toBe(HttpStatus.CONFLICT);
      expect(exception.getResponse()).toEqual({
        statusCode: 409,
        code: 'INSUFFICIENT_STOCK',
        message: expect.any(String) as string,
        details: { availableStock: 2 },
      });
    }
  });

  it('leaves details out when the error has no extra fields', () => {
    expect(() =>
      sendResult(err({ code: 'NOTHING_EXTRA' }), () => null),
    ).toThrow(
      expect.objectContaining({
        response: {
          statusCode: 500,
          code: 'NOTHING_EXTRA',
          message: expect.any(String) as string,
        },
      }) as Error,
    );
  });
});
