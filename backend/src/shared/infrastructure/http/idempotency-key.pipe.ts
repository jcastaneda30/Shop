import { Injectable, PipeTransform } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { errorException } from './error-body';

@Injectable()
export class IdempotencyKeyPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (typeof value !== 'string' || !isUUID(value, '4')) {
      throw errorException('IDEMPOTENCY_KEY_REQUIRED');
    }
    return value;
  }
}
