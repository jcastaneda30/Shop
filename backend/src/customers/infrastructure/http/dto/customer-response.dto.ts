import { ApiProperty } from '@nestjs/swagger';
import type { CustomerView } from '../../../application/customer-view';
import { maskEmail, maskPhone } from '../../../domain/services/contact-masking';

/** Contact data is always masked: no response carries the full email or phone. */
export class CustomerResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Ana María Pérez' })
  fullName: string;

  @ApiProperty({ example: 'a***@example.com', description: 'Masked.' })
  email: string;

  @ApiProperty({ example: '*********4567', description: 'Masked.' })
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
