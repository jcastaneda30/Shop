import { err, ok, type Result } from '../../../shared/domain/result';
import type { InvalidCustomer } from '../errors/customer-errors';

const PHONE_PATTERN = /^\+?\d{7,19}$/;

export class Phone {
  private constructor(readonly value: string) {}

  static create(raw: string): Result<Phone, InvalidCustomer> {
    if (!PHONE_PATTERN.test(raw)) {
      return err({ code: 'INVALID_CUSTOMER', field: 'phone' });
    }
    return ok(new Phone(raw));
  }
}
