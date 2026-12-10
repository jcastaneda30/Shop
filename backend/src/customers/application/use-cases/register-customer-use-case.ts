import { andThenAsync, ok, type Result } from '../../../shared/domain/result';
import { Customer } from '../../domain/entities/customer';
import type { InvalidCustomer } from '../../domain/errors/customer-errors';
import type { CustomerRepository } from '../../domain/ports/customer-repository';
import { Email } from '../../domain/value-objects/email';
import { Phone } from '../../domain/value-objects/phone';
import { toCustomerView, type CustomerView } from '../customer-view';

export type RegisterCustomerInput = {
  fullName: string;
  email: string;
  phone: string;
};
export type RegisterCustomerOutput = {
  customer: CustomerView;
  created: boolean;
};
export type RegisterCustomerError = InvalidCustomer;

/** UC-05 Register customer: creates the guest customer, or updates the name and phone of an existing email. */
export class RegisterCustomerUseCase {
  constructor(private readonly customers: CustomerRepository) {}

  async execute(
    input: RegisterCustomerInput,
  ): Promise<Result<RegisterCustomerOutput, RegisterCustomerError>> {
    return andThenAsync(Customer.validateName(input.fullName), (fullName) =>
      andThenAsync(Email.create(input.email), (email) =>
        andThenAsync(Phone.create(input.phone), async (phone) => {
          const { customer, created } = await this.customers.upsertByEmail({
            fullName,
            email,
            phone,
          });
          return ok({ customer: toCustomerView(customer), created });
        }),
      ),
    );
  }
}
