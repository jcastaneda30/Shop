import type { Customer as CustomerRecord } from '../../../generated/prisma/client';
import { Customer } from '../../domain/entities/customer';
import { Email } from '../../domain/value-objects/email';
import { Phone } from '../../domain/value-objects/phone';

export const CustomerMapper = {
  /** Records come from our own database, so an invalid one is a bug, not an expected failure. */
  toDomain(record: CustomerRecord): Customer {
    const email = Email.create(record.email);
    const phone = Phone.create(record.phone);
    const customer =
      email.ok && phone.ok
        ? Customer.create({
            id: record.id,
            fullName: record.fullName,
            email: email.value,
            phone: phone.value,
          })
        : null;
    if (!customer?.ok)
      throw new Error(`Stored customer ${record.id} is invalid`);
    return customer.value;
  },
};
