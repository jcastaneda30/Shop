import { InMemoryCustomerRepository } from '../../../../test/support/in-memory-customer-repository';
import { RegisterCustomerUseCase } from './register-customer-use-case';

describe('RegisterCustomerUseCase', () => {
  const input = {
    fullName: 'Jane Doe',
    email: 'jane@example.com',
    phone: '+573001234567',
  };

  it('creates a new customer', async () => {
    const result = await new RegisterCustomerUseCase(
      new InMemoryCustomerRepository(),
    ).execute(input);

    expect(result).toEqual({
      ok: true,
      value: {
        customer: { id: expect.any(String) as string, ...input },
        created: true,
      },
    });
  });

  it('updates the name and phone of an existing email, keeping its ID', async () => {
    const useCase = new RegisterCustomerUseCase(
      new InMemoryCustomerRepository(),
    );
    const first = await useCase.execute(input);

    const second = await useCase.execute({
      fullName: 'Jane Smith',
      email: 'JANE@example.com',
      phone: '3009998877',
    });

    expect(second).toEqual({
      ok: true,
      value: {
        customer: {
          id: first.ok && first.value.customer.id,
          fullName: 'Jane Smith',
          email: 'jane@example.com',
          phone: '3009998877',
        },
        created: false,
      },
    });
  });

  it.each([
    ['email', { email: 'not-an-email' }],
    ['phone', { phone: '12' }],
    ['fullName', { fullName: 'J' }],
  ])('returns INVALID_CUSTOMER for a bad %s', async (field, change) => {
    const result = await new RegisterCustomerUseCase(
      new InMemoryCustomerRepository(),
    ).execute({ ...input, ...change });

    expect(result).toEqual({
      ok: false,
      error: { code: 'INVALID_CUSTOMER', field },
    });
  });
});
