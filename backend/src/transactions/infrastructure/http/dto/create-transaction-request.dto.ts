import { Type } from 'class-transformer';
import { IsInt, IsUUID, Max, Min, ValidateNested } from 'class-validator';
import { MAX_UNITS_PER_PURCHASE } from '../../../../shared/domain/value-objects/quantity';
import { PaymentDto } from './payment.dto';
import { ShippingAddressDto } from './shipping-address.dto';

/** No amount field exists here: the backend always calculates the amounts. */
export class CreateTransactionRequestDto {
  @IsUUID('4')
  productId: string;

  @IsInt()
  @Min(1)
  @Max(MAX_UNITS_PER_PURCHASE)
  quantity: number;

  @IsUUID('4')
  customerId: string;

  @ValidateNested()
  @Type(() => ShippingAddressDto)
  shippingAddress: ShippingAddressDto;

  @ValidateNested()
  @Type(() => PaymentDto)
  payment: PaymentDto;
}
