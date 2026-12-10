import { HttpException } from '@nestjs/common';
import { messageForCode, statusForCode } from './error-status-map';

/** The single error shape of the API contract. */
export type ErrorBody = {
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
};

export const errorException = (
  code: string,
  details?: Record<string, unknown>,
): HttpException => {
  const statusCode = statusForCode(code);
  const body: ErrorBody = { statusCode, code, message: messageForCode(code) };
  if (details && Object.keys(details).length > 0) body.details = details;
  return new HttpException(body, statusCode);
};
