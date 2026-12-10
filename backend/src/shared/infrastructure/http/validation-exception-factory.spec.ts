import { HttpException, ValidationPipe } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsString, Length, ValidateNested } from 'class-validator';
import { validationExceptionFactory } from './validation-exception-factory';

class AddressDto {
  @IsString()
  @Length(2, 100)
  city: string;
}

class OrderDto {
  @IsInt()
  quantity: number;

  @ValidateNested()
  @Type(() => AddressDto)
  address: AddressDto;
}

describe('validationExceptionFactory', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: validationExceptionFactory,
  });

  const validate = (body: unknown) =>
    pipe.transform(body, { type: 'body', metatype: OrderDto });

  const failure = async (body: unknown) => {
    try {
      await validate(body);
    } catch (error) {
      return (error as HttpException).getResponse();
    }
    throw new Error('validation should fail');
  };

  it('accepts a valid body', async () => {
    await expect(
      validate({ quantity: 1, address: { city: 'Cali' } }),
    ).resolves.toBeInstanceOf(OrderDto);
  });

  it('rejects an extra amount field with VALIDATION_ERROR', async () => {
    expect(
      await failure({
        quantity: 1,
        address: { city: 'Cali' },
        totalInCents: 1,
      }),
    ).toEqual({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: expect.any(String) as string,
      details: {
        fields: [{ field: 'totalInCents', errors: [expect.any(String)] }],
      },
    });
  });

  it('validates nested objects and reports the field path', async () => {
    expect(
      await failure({ quantity: 'x', address: { city: 'C' } }),
    ).toMatchObject({
      details: {
        fields: [
          { field: 'quantity', errors: [expect.any(String)] },
          { field: 'address.city', errors: [expect.any(String)] },
        ],
      },
    });
  });
});
