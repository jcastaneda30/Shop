import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

export class ShippingAddressDto {
  @ApiProperty({ minLength: 3, maxLength: 120, example: 'Ana María Pérez' })
  @IsString()
  @Length(3, 120)
  recipientName: string;

  @ApiProperty({ pattern: '^\\+?\\d{7,19}$', example: '+573001234567' })
  @IsString()
  @Matches(/^\+?\d{7,19}$/)
  recipientPhone: string;

  @ApiProperty({ minLength: 5, maxLength: 200, example: 'Calle 10 # 20-30' })
  @IsString()
  @Length(5, 200)
  addressLine1: string;

  @ApiPropertyOptional({ maxLength: 200, example: 'Apto 501' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  addressLine2?: string;

  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Medellín' })
  @IsString()
  @Length(2, 100)
  city: string;

  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Antioquia' })
  @IsString()
  @Length(2, 100)
  region: string;

  @ApiPropertyOptional({ pattern: '^\\d{6}$', example: '050021' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  postalCode?: string;

  @ApiProperty({ enum: ['CO'] })
  @IsIn(['CO'])
  country: string;
}
