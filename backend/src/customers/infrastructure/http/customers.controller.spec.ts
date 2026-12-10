import { HttpException } from '@nestjs/common';
import type { Response } from 'express';
import { err, ok } from '../../../shared/domain/result';
import type { GetCustomerUseCase } from '../../application/use-cases/get-customer-use-case';
import type { RegisterCustomerUseCase } from '../../application/use-cases/register-customer-use-case';
import { CustomersController } from './customers.controller';

describe('CustomersController', () => {
  const registerCustomer = { execute: jest.fn() };
  const getCustomer = { execute: jest.fn() };
  const controller = new CustomersController(
    registerCustomer as unknown as RegisterCustomerUseCase,
    getCustomer as unknown as GetCustomerUseCase,
  );
  const customer = {
    id: 'c1',
    fullName: 'Jane Doe',
    email: 'jane@example.com',
    phone: '+573001234567',
  };
  const masked = {
    id: 'c1',
    fullName: 'Jane Doe',
    email: 'j***@example.com',
    phone: '*********4567',
  };
  const body = {
    fullName: 'Jane Doe',
    email: 'jane@example.com',
    phone: '+573001234567',
  };

  it.each([
    [true, 201],
    [false, 200],
  ])(
    'POST /customers with created=%p answers %i with masked contact data',
    async (created, status) => {
      registerCustomer.execute.mockResolvedValue(ok({ customer, created }));
      const response = { status: jest.fn() };

      expect(
        await controller.register(body, response as unknown as Response),
      ).toEqual(masked);
      expect(registerCustomer.execute).toHaveBeenCalledWith(body);
      expect(response.status).toHaveBeenCalledWith(status);
    },
  );

  it('GET /customers/:id returns the masked customer, or 404', async () => {
    getCustomer.execute.mockResolvedValueOnce(ok(customer));
    getCustomer.execute.mockResolvedValueOnce(
      err({ code: 'CUSTOMER_NOT_FOUND', customerId: 'c1' }),
    );

    expect(await controller.get('c1')).toEqual(masked);
    await expect(controller.get('c1')).rejects.toMatchObject({
      status: 404,
      response: { code: 'CUSTOMER_NOT_FOUND' },
    } as Partial<HttpException>);
  });
});
