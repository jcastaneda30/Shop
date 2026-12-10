import { randomUUID } from 'node:crypto';
import { Customer } from '../../src/customers/domain/entities/customer';
import type {
  CustomerContact,
  CustomerRepository,
} from '../../src/customers/domain/ports/customer-repository';

export class InMemoryCustomerRepository implements CustomerRepository {
  readonly customers = new Map<string, Customer>();

  constructor(customers: Customer[] = []) {
    customers.forEach((customer) => this.customers.set(customer.id, customer));
  }

  upsertByEmail(contact: CustomerContact) {
    const existing = [...this.customers.values()].find(
      (customer) => customer.email.value === contact.email.value,
    );
    const result = Customer.create({
      id: existing?.id ?? randomUUID(),
      ...contact,
    });
    if (!result.ok) throw new Error('invalid customer in fake');
    this.customers.set(result.value.id, result.value);
    return Promise.resolve({ customer: result.value, created: !existing });
  }

  findById(id: string) {
    return Promise.resolve(this.customers.get(id) ?? null);
  }
}
