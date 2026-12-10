import { Email } from '../value-objects/email';
import { Phone } from '../value-objects/phone';
import { Customer } from './customer';

const email = Email.create('jane@example.com');
const phone = Phone.create('+573001234567');
if (!email.ok || !phone.ok) throw new Error('setup');

describe('Customer', () => {
  it('creates a customer with a trimmed name', () => {
    const result = Customer.create({
      id: 'c1',
      fullName: '  Jane Doe ',
      email: email.value,
      phone: phone.value,
    });

    expect(result.ok && result.value.fullName).toBe('Jane Doe');
  });

  it.each(['Jo', 'x'.repeat(121)])('rejects the name %p', (fullName) => {
    expect(
      Customer.create({
        id: 'c1',
        fullName,
        email: email.value,
        phone: phone.value,
      }),
    ).toEqual({
      ok: false,
      error: { code: 'INVALID_CUSTOMER', field: 'fullName' },
    });
  });
});
