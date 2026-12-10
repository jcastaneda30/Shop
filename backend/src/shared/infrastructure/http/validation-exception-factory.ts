import type { HttpException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { errorException } from './error-body';

type FieldError = { field: string; errors: string[] };

const flatten = (errors: ValidationError[], parent = ''): FieldError[] =>
  errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = error.constraints
      ? [{ field, errors: Object.values(error.constraints) }]
      : [];
    return [...own, ...flatten(error.children ?? [], field)];
  });

/** Builds `400 VALIDATION_ERROR` with every failing field path in `details.fields`. */
export const validationExceptionFactory = (
  errors: ValidationError[],
): HttpException =>
  errorException('VALIDATION_ERROR', { fields: flatten(errors) });
