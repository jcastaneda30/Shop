import { transactionRecord } from '../../../../test/support/transaction-records';
import { SHIPPING_ADDRESS } from '../../../../test/support/transaction-fixtures';
import type { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PrismaDeliveryRepository } from './prisma-delivery-repository';

describe('PrismaDeliveryRepository', () => {
  const findUnique = jest.fn();
  const repository = new PrismaDeliveryRepository({
    delivery: { findUnique },
  } as unknown as PrismaService);
  const createdAt = new Date('2026-12-10T10:05:00Z');
  const record = {
    id: 'd1',
    transactionId: 'tx1',
    status: 'PENDING',
    shippedAt: null,
    deliveredAt: null,
    createdAt,
    updatedAt: createdAt,
    transaction: transactionRecord(),
  };

  beforeEach(() => findUnique.mockReset());

  it('reads the delivery with the address from its transaction', async () => {
    findUnique.mockResolvedValue(record);

    expect(await repository.findById('d1')).toEqual({
      id: 'd1',
      transactionId: 'tx1',
      status: 'PENDING',
      shippingAddress: SHIPPING_ADDRESS,
      createdAt,
      shippedAt: null,
      deliveredAt: null,
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'd1' },
      include: { transaction: true },
    });
  });

  it('finds by transaction ID, or null', async () => {
    findUnique.mockResolvedValue(null);

    expect(await repository.findByTransactionId('tx1')).toBeNull();
    expect(findUnique).toHaveBeenCalledWith({
      where: { transactionId: 'tx1' },
      include: { transaction: true },
    });
  });
});
