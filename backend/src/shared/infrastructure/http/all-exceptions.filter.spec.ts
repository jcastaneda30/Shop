import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { errorException } from './error-body';

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();
  let response: {
    status: jest.Mock<unknown, [number]>;
    json: jest.Mock<unknown, [Record<string, unknown>]>;
  };
  let host: ArgumentsHost;

  beforeEach(() => {
    response = {
      status: jest.fn<unknown, [number]>(),
      json: jest.fn<unknown, [Record<string, unknown>]>(),
    };
    response.status.mockReturnValue(response);
    host = {
      switchToHttp: () => ({ getResponse: () => response }),
    } as unknown as ArgumentsHost;
  });

  const sent = () => ({
    status: response.status.mock.calls[0][0],
    body: response.json.mock.calls[0][0],
  });

  it('keeps an exception that already has the contract body', () => {
    filter.catch(
      errorException('INSUFFICIENT_STOCK', { availableStock: 1 }),
      host,
    );

    expect(sent()).toEqual({
      status: 409,
      body: expect.objectContaining({
        code: 'INSUFFICIENT_STOCK',
        details: { availableStock: 1 },
      }) as unknown,
    });
  });

  it.each([
    [new NotFoundException('Cannot GET /nope'), 404, 'NOT_FOUND'],
    [
      new BadRequestException('Validation failed (uuid is expected)'),
      400,
      'VALIDATION_ERROR',
    ],
    [
      new HttpException('ThrottlerException', HttpStatus.TOO_MANY_REQUESTS),
      429,
      'RATE_LIMITED',
    ],
  ])(
    'turns a framework exception into the contract body',
    (exception, status, code) => {
      filter.catch(exception, host);

      expect(sent()).toEqual({
        status,
        body: {
          statusCode: status,
          code,
          message: expect.any(String) as string,
        },
      });
    },
  );

  it('turns an unexpected error into a 500 without leaking its message', () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    filter.catch(new Error('password=secret in connection string'), host);

    expect(sent()).toEqual({
      status: 500,
      body: {
        statusCode: 500,
        code: 'INTERNAL_ERROR',
        message: 'Unexpected error.',
      },
    });
    expect(log).toHaveBeenCalled();
  });
});
