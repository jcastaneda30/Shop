import { err, ok, type Result } from '../../../shared/domain/result';
import type { InvalidCustomer } from '../errors/customer-errors';
import type { Email } from '../value-objects/email';
import type { Phone } from '../value-objects/phone';

export type CustomerProps = {
  id: string;
  fullName: string;
  email: Email;
  phone: Phone;
};

const validName = (fullName: string): Result<string, InvalidCustomer> => {
  const name = fullName.trim();
  return name.length >= 3 && name.length <= 120
    ? ok(name)
    : err({ code: 'INVALID_CUSTOMER', field: 'fullName' });
};

/** A guest customer, identified by email. There is no login. */
export class Customer {
  private constructor(private readonly props: CustomerProps) {}

  static create(props: CustomerProps): Result<Customer, InvalidCustomer> {
    const name = validName(props.fullName);
    return name.ok
      ? ok(new Customer({ ...props, fullName: name.value }))
      : name;
  }

  /** Validates a name without building a customer, for new registrations that have no ID yet. */
  static validateName(fullName: string): Result<string, InvalidCustomer> {
    return validName(fullName);
  }

  get id(): string {
    return this.props.id;
  }
  get fullName(): string {
    return this.props.fullName;
  }
  get email(): Email {
    return this.props.email;
  }
  get phone(): Phone {
    return this.props.phone;
  }
}
