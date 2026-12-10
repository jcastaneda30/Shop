import {
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

export class ShippingAddressDto {
  @IsString()
  @Length(3, 120)
  recipientName: string;

  @IsString()
  @Matches(/^\+?\d{7,19}$/)
  recipientPhone: string;

  @IsString()
  @Length(5, 200)
  addressLine1: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  addressLine2?: string;

  @IsString()
  @Length(2, 100)
  city: string;

  @IsString()
  @Length(2, 100)
  region: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  postalCode?: string;

  @IsIn(['CO'])
  country: string;
}
