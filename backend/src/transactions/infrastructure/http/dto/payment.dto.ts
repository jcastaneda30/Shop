import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Length, Max, Min } from 'class-validator';

export class PaymentDto {
  /** Single-use token from the browser. Never logged or stored. */
  @ApiProperty({
    minLength: 1,
    maxLength: 128,
    description:
      'Single-use token the browser gets from the payment gateway. The card data never reaches this API.',
  })
  @IsString()
  @Length(1, 128)
  cardToken: string;

  @ApiProperty({ minimum: 1, maximum: 36, example: 1 })
  @IsInt()
  @Min(1)
  @Max(36)
  installments: number;

  @ApiProperty({
    description: 'endUserPolicy.acceptanceToken from GET /checkout/config.',
  })
  @IsString()
  @IsNotEmpty()
  acceptanceToken: string;

  @ApiProperty({
    description: 'personalDataAuth.acceptanceToken from GET /checkout/config.',
  })
  @IsString()
  @IsNotEmpty()
  personalDataAuthToken: string;
}
