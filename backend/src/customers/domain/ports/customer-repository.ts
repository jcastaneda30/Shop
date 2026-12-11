import type { Customer } from '../entities/customer';
import type { Email } from '../value-objects/email';
import type { Phone } from '../value-objects/phone';

export const CUSTOMER_REPOSITORY = Symbol('CustomerRepository');

export type CustomerContact = { fullName: string; email: Email; phone: Phone };

export interface CustomerRepository {
  /** Creates the customer, or updates the name and phone of the one with that email. */
  upsertByEmail(
    contact: CustomerContact,
  ): Promise<{ customer: Customer; created: boolean }>;
  findById(id: string): Promise<Customer | null>;
}
