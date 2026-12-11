import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateCustomerRequestDto {
  @ApiProperty({ minLength: 3, maxLength: 120, example: 'Ana María Pérez' })
  @Transform(trim)
  @IsString()
  @Length(3, 120)
  fullName: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @ApiProperty({
    format: 'email',
    maxLength: 254,
    example: 'ana@example.com',
    description: 'An existing email updates that customer.',
  })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ pattern: '^\\+?\\d{7,19}$', example: '+573001234567' })
  @IsString()
  @Matches(/^\+?\d{7,19}$/)
  phone: string;
}
