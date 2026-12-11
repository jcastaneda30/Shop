import { IsInt, IsNotEmpty, IsString, Length, Max, Min } from 'class-validator';

export class PaymentDto {
  /** Single-use token from the browser. Never logged or stored. */
  @IsString()
  @Length(1, 128)
  cardToken: string;

  @IsInt()
  @Min(1)
  @Max(36)
  installments: number;

  @IsString()
  @IsNotEmpty()
  acceptanceToken: string;

  @IsString()
  @IsNotEmpty()
  personalDataAuthToken: string;
}
