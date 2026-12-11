import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsUUID, Max, Min, ValidateNested } from 'class-validator';
import { MAX_UNITS_PER_PURCHASE } from '../../../../shared/domain/value-objects/quantity';
import { PaymentDto } from './payment.dto';
import { ShippingAddressDto } from './shipping-address.dto';

/** No amount field exists here: the backend always calculates the amounts. */
export class CreateTransactionRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  productId: string;

  @ApiProperty({ minimum: 1, maximum: MAX_UNITS_PER_PURCHASE })
  @IsInt()
  @Min(1)
  @Max(MAX_UNITS_PER_PURCHASE)
  quantity: number;

  @ApiProperty({ format: 'uuid', description: 'From POST /customers.' })
  @IsUUID('4')
  customerId: string;

  @ApiProperty({ type: ShippingAddressDto })
  @ValidateNested()
  @Type(() => ShippingAddressDto)
  shippingAddress: ShippingAddressDto;

  @ApiProperty({ type: PaymentDto })
  @ValidateNested()
  @Type(() => PaymentDto)
  payment: PaymentDto;
}
