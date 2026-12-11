import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiResponse } from '@nestjs/swagger';
import type { ErrorBody } from './error-body';
import { statusForCode } from './error-status-map';

/** Swagger view of {@link ErrorBody}, the single error shape of the API. */
export class ErrorResponseDto implements ErrorBody {
  @ApiProperty({ example: 404 })
  statusCode: number;

  @ApiProperty({ example: 'PRODUCT_NOT_FOUND' })
  code: string;

  @ApiProperty({ example: 'The product does not exist.' })
  message: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description:
      'Only for some codes: `fields` (VALIDATION_ERROR), `availableStock` (INSUFFICIENT_STOCK), `transactionId` (IDEMPOTENCY_KEY_REUSED).',
  })
  details?: Record<string, unknown>;
}

/**
 * Documents the error responses of a route from its error codes, one entry per
 * status, so the docs use the same code → status map as the API.
 */
export const ApiErrorResponses = (...codes: string[]) => {
  const codesByStatus = new Map<number, string[]>();
  for (const code of codes) {
    const status = statusForCode(code);
    codesByStatus.set(status, [...(codesByStatus.get(status) ?? []), code]);
  }
  return applyDecorators(
    ...[...codesByStatus].map(([status, statusCodes]) =>
      ApiResponse({
        status,
        type: ErrorResponseDto,
        description: statusCodes.map((code) => `\`${code}\``).join(', '),
      }),
    ),
  );
};
