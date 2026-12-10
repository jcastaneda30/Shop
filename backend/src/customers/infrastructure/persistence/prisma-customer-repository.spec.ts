import { aCustomer } from '../../../../test/support/customer-fixtures';
import { Prisma } from '../../../generated/prisma/client';
import type { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PrismaCustomerRepository } from './prisma-customer-repository';

const record = (
  overrides: Partial<{ fullName: string; phone: string }> = {},
) => ({
  id: 'c1',
  fullName: 'Jane Doe',
  email: 'jane@example.com',
  phone: '+573001234567',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const uniqueViolation = () =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });

describe('PrismaCustomerRepository', () => {
  const customer = {
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const prisma = {
    customer,
    $transaction: (work: (tx: unknown) => Promise<unknown>) =>
      work({ customer }),
  } as unknown as PrismaService;
  const repository = new PrismaCustomerRepository(prisma);
  const existing = aCustomer();
  const contact = {
    fullName: 'Jane Smith',
    email: existing.email,
    phone: existing.phone,
  };

  beforeEach(() => jest.resetAllMocks());

  it('creates the customer when the email is new', async () => {
    customer.findUnique.mockResolvedValue(null);
    customer.create.mockResolvedValue(record({ fullName: 'Jane Smith' }));

    const result = await repository.upsertByEmail(contact);

    expect(customer.create).toHaveBeenCalledWith({
      data: {
        fullName: 'Jane Smith',
        phone: '+573001234567',
        email: 'jane@example.com',
      },
    });
    expect(result.created).toBe(true);
    expect(result.customer.fullName).toBe('Jane Smith');
  });

  it('updates the name and phone when the email exists', async () => {
    customer.findUnique.mockResolvedValue(record());
    customer.update.mockResolvedValue(record({ fullName: 'Jane Smith' }));

    const result = await repository.upsertByEmail(contact);

    expect(customer.update).toHaveBeenCalledWith({
      where: { email: 'jane@example.com' },
      data: { fullName: 'Jane Smith', phone: '+573001234567' },
    });
    expect(result.created).toBe(false);
  });

  it('retries once when a concurrent request created the same email', async () => {
    customer.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(record());
    customer.create.mockRejectedValue(uniqueViolation());
    customer.update.mockResolvedValue(record({ fullName: 'Jane Smith' }));

    const result = await repository.upsertByEmail(contact);

    expect(result.created).toBe(false);
    expect(customer.update).toHaveBeenCalledTimes(1);
  });

  it('rethrows other errors', async () => {
    customer.findUnique.mockRejectedValue(new Error('database down'));

    await expect(repository.upsertByEmail(contact)).rejects.toThrow(
      'database down',
    );
  });

  it('finds a customer by ID, or null', async () => {
    customer.findUnique
      .mockResolvedValueOnce(record())
      .mockResolvedValueOnce(null);

    expect((await repository.findById('c1'))?.email.value).toBe(
      'jane@example.com',
    );
    expect(await repository.findById('nope')).toBeNull();
  });
});
