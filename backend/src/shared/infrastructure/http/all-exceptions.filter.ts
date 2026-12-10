import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { errorException } from './error-body';

const CODE_FOR_STATUS: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
};

const hasContractBody = (body: unknown): boolean =>
  typeof body === 'object' && body !== null && 'code' in body;

/**
 * Every error leaves the API with the contract body. Unexpected errors become
 * a 500 that never carries their message or stack; those go to the log only.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const contractException = this.toContractException(exception);
    response
      .status(contractException.getStatus())
      .json(contractException.getResponse());
  }

  private toContractException(exception: unknown): HttpException {
    if (exception instanceof HttpException) {
      if (hasContractBody(exception.getResponse())) return exception;
      const code = CODE_FOR_STATUS[exception.getStatus()];
      if (code) return errorException(code);
    }
    this.logger.error(
      'Unexpected error',
      exception instanceof Error ? exception.stack : String(exception),
    );
    return errorException('INTERNAL_ERROR');
  }
}
