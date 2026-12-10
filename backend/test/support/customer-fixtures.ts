import { Customer } from '../../src/customers/domain/entities/customer';
import { Email } from '../../src/customers/domain/value-objects/email';
import { Phone } from '../../src/customers/domain/value-objects/phone';

export function aCustomer(
  overrides: {
    id?: string;
    fullName?: string;
    email?: string;
    phone?: string;
  } = {},
): Customer {
  const email = Email.create(overrides.email ?? 'jane@example.com');
  const phone = Phone.create(overrides.phone ?? '+573001234567');
  if (!email.ok || !phone.ok) throw new Error('invalid customer fixture');
  const customer = Customer.create({
    id: overrides.id ?? '0b8e7d0c-1b0e-4a8e-9a43-55f8c3f7a001',
    fullName: overrides.fullName ?? 'Jane Doe',
    email: email.value,
    phone: phone.value,
  });
  if (!customer.ok) throw new Error('invalid customer fixture');
  return customer.value;
}
