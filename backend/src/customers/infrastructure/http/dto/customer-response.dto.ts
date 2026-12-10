import type { CustomerView } from '../../../application/customer-view';
import { maskEmail, maskPhone } from '../../../domain/services/contact-masking';

/** Contact data is always masked: no response carries the full email or phone. */
export class CustomerResponseDto {
  id: string;
  fullName: string;
  email: string;
  phone: string;

  static from(customer: CustomerView): CustomerResponseDto {
    return Object.assign(new CustomerResponseDto(), {
      id: customer.id,
      fullName: customer.fullName,
      email: maskEmail(customer.email),
      phone: maskPhone(customer.phone),
    });
  }
}
