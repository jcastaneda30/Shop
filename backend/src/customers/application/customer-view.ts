import type { Customer } from '../domain/entities/customer';

/** Plain customer data. The HTTP layer masks the email and phone before answering. */
export type CustomerView = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
};

export const toCustomerView = (customer: Customer): CustomerView => ({
  id: customer.id,
  fullName: customer.fullName,
  email: customer.email.value,
  phone: customer.phone.value,
});
