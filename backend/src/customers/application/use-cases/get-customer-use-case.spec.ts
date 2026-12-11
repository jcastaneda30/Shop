import { aCustomer } from '../../../../test/support/customer-fixtures';
import { InMemoryCustomerRepository } from '../../../../test/support/in-memory-customer-repository';
import { GetCustomerUseCase } from './get-customer-use-case';

describe('GetCustomerUseCase', () => {
  const useCase = new GetCustomerUseCase(
    new InMemoryCustomerRepository([aCustomer({ id: 'c1' })]),
  );

  it('returns the customer', async () => {
    expect(await useCase.execute({ customerId: 'c1' })).toEqual({
      ok: true,
      value: {
        id: 'c1',
        fullName: 'Jane Doe',
        email: 'jane@example.com',
        phone: '+573001234567',
      },
    });
  });

  it('returns CUSTOMER_NOT_FOUND for an unknown ID', async () => {
    expect(await useCase.execute({ customerId: 'nope' })).toEqual({
      ok: false,
      error: { code: 'CUSTOMER_NOT_FOUND', customerId: 'nope' },
    });
  });
});
