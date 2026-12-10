import { err, ok, type Result } from '../../../shared/domain/result';
import type { CustomerNotFound } from '../../domain/errors/customer-errors';
import type { CustomerRepository } from '../../domain/ports/customer-repository';
import { toCustomerView, type CustomerView } from '../customer-view';

export type GetCustomerInput = { customerId: string };
export type GetCustomerError = CustomerNotFound;

/** UC-06 Get customer. */
export class GetCustomerUseCase {
  constructor(private readonly customers: CustomerRepository) {}

  async execute(
    input: GetCustomerInput,
  ): Promise<Result<CustomerView, GetCustomerError>> {
    const customer = await this.customers.findById(input.customerId);
    return customer
      ? ok(toCustomerView(customer))
      : err({ code: 'CUSTOMER_NOT_FOUND', customerId: input.customerId });
  }
}
