import type { DomainError } from '../../domain/domain-error';
import type { Result } from '../../domain/result';
import { errorException } from './error-body';

/**
 * Ends a controller: maps a success to its response DTO, or throws the
 * contract error for a failure. Fields of the error other than `code`
 * become `details`.
 */
export function sendResult<T, E extends DomainError, R>(
  result: Result<T, E>,
  toResponse: (value: T) => R,
): R {
  if (result.ok) return toResponse(result.value);
  const { code, ...details } = result.error;
  throw errorException(code, details);
}
