import { err, ok, type Result } from '../../../shared/domain/result';
import type { InvalidCustomer } from '../errors/customer-errors';

const MAX_EMAIL_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Identifies the guest customer, so it is normalized: trimmed and lowercased. */
export class Email {
  private constructor(readonly value: string) {}

  static create(raw: string): Result<Email, InvalidCustomer> {
    const value = raw.trim().toLowerCase();
    if (value.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(value)) {
      return err({ code: 'INVALID_CUSTOMER', field: 'email' });
    }
    return ok(new Email(value));
  }
}
