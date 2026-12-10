import { transactionRecord } from '../../../../test/support/transaction-records';
import { aPendingTransaction } from '../../../../test/support/transaction-fixtures';
import { Prisma } from '../../../generated/prisma/client';
import type { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PrismaTransactionRepository } from './prisma-transaction-repository';
import { TransactionMapper } from './transaction-mapper';

describe('PrismaTransactionRepository', () => {
  const tx = {
    product: {
      updateMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    transaction: {
      create: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    delivery: { create: jest.fn() },
  };
  const prisma = {
    ...tx,
    $transaction: (work: (client: typeof tx) => Promise<unknown>) => work(tx),
  } as unknown as PrismaService;
  const repository = new PrismaTransactionRepository(prisma);
  const pending = aPendingTransaction();

  beforeEach(() => jest.resetAllMocks());

  it('maps a record to the entity and back', () => {
    const record = transactionRecord({ delivery: { id: 'd1' } });

    const transaction = TransactionMapper.toDomain(record);

    expect(transaction.toProps().deliveryId).toBe('d1');
    expect(TransactionMapper.toCreateData(transaction)).toEqual(
      TransactionMapper.toCreateData(pending),
    );
  });

  describe('reserveStockAndCreate', () => {
    it('decrements the stock only if enough units remain, then inserts the transaction', async () => {
      tx.product.updateMany.mockResolvedValue({ count: 1 });
      tx.transaction.create.mockResolvedValue(transactionRecord());

      const result = await repository.reserveStockAndCreate(pending);

      expect(tx.product.updateMany).toHaveBeenCalledWith({
        where: {
          id: pending.toProps().productId,
          isActive: true,
          stock: { gte: 2 },
        },
        data: { stock: { decrement: 2 } },
      });
      expect(result.ok && result.value.id).toBe(pending.id);
    });

    it('returns INSUFFICIENT_STOCK with the units left and inserts nothing', async () => {
      tx.product.updateMany.mockResolvedValue({ count: 0 });
      tx.product.findUnique.mockResolvedValue({ stock: 1 });

      expect(await repository.reserveStockAndCreate(pending)).toEqual({
        ok: false,
        error: { code: 'INSUFFICIENT_STOCK', availableStock: 1 },
      });
      expect(tx.transaction.create).not.toHaveBeenCalled();
    });

    it('turns a unique violation on the idempotency key into DUPLICATE_IDEMPOTENCY_KEY', async () => {
      tx.product.updateMany.mockResolvedValue({ count: 1 });
      tx.transaction.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      tx.transaction.findUnique.mockResolvedValue(transactionRecord());

      expect(await repository.reserveStockAndCreate(pending)).toEqual({
        ok: false,
        error: { code: 'DUPLICATE_IDEMPOTENCY_KEY' },
      });
    });

    it('rethrows any other error', async () => {
      tx.product.updateMany.mockRejectedValue(new Error('database down'));

      await expect(repository.reserveStockAndCreate(pending)).rejects.toThrow(
        'database down',
      );
    });
  });

  it.each([
    [1, true],
    [0, false],
  ])(
    'save writes only while the status is the expected one (count %i)',
    async (count, saved) => {
      tx.transaction.updateMany.mockResolvedValue({ count });

      expect(await repository.save(pending, 'PENDING')).toBe(saved);
      expect(tx.transaction.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: pending.id, status: 'PENDING' },
        }),
      );
    },
  );

  it('finds by ID and by idempotency key, or null', async () => {
    tx.transaction.findUnique
      .mockResolvedValueOnce(transactionRecord())
      .mockResolvedValueOnce(null);

    expect((await repository.findById(pending.id))?.id).toBe(pending.id);
    expect(await repository.findByIdempotencyKey('nope')).toBeNull();
  });

  describe('finalize', () => {
    const finalizedAt = new Date('2026-12-10T10:05:00Z');
    const delivery = {
      id: 'd1',
      transactionId: pending.id,
      status: 'PENDING' as const,
      createdAt: finalizedAt,
    };

    it('updates only a PENDING transaction and creates its delivery in the same database transaction', async () => {
      tx.transaction.updateMany.mockResolvedValue({ count: 1 });
      tx.transaction.findUnique.mockResolvedValue(
        transactionRecord({ status: 'APPROVED', delivery: { id: 'd1' } }),
      );

      const result = await repository.finalize({
        transactionId: pending.id,
        status: 'APPROVED',
        statusMessage: null,
        finalizedAt,
        delivery,
      });

      expect(tx.transaction.updateMany).toHaveBeenCalledWith({
        where: { id: pending.id, status: 'PENDING' },
        data: { status: 'APPROVED', statusMessage: null, finalizedAt },
      });
      expect(tx.delivery.create).toHaveBeenCalledWith({
        data: {
          id: 'd1',
          transactionId: pending.id,
          status: 'PENDING',
          createdAt: finalizedAt,
        },
      });
      expect(result.ok && result.value.toProps().deliveryId).toBe('d1');
    });

    it('returns TRANSACTION_ALREADY_FINALIZED and creates nothing when it is no longer PENDING', async () => {
      tx.transaction.updateMany.mockResolvedValue({ count: 0 });

      const result = await repository.finalize({
        transactionId: pending.id,
        status: 'APPROVED',
        statusMessage: null,
        finalizedAt,
        delivery,
      });

      expect(result).toEqual({
        ok: false,
        error: {
          code: 'TRANSACTION_ALREADY_FINALIZED',
          transactionId: pending.id,
        },
      });
      expect(tx.delivery.create).not.toHaveBeenCalled();
    });
  });

  describe('releaseStock', () => {
    const releasedAt = new Date('2026-12-10T10:20:00Z');

    it('marks the release and returns the units when it wins the conditional update', async () => {
      tx.transaction.updateMany.mockResolvedValue({ count: 1 });

      expect(await repository.releaseStock(pending, releasedAt)).toBe(true);
      expect(tx.transaction.updateMany).toHaveBeenCalledWith({
        where: {
          id: pending.id,
          status: { in: ['DECLINED', 'VOIDED', 'ERROR'] },
          stockReleasedAt: null,
        },
        data: { stockReleasedAt: releasedAt },
      });
      expect(tx.product.update).toHaveBeenCalledWith({
        where: { id: pending.toProps().productId },
        data: { stock: { increment: 2 } },
      });
    });

    it('returns no units when the stock was already released', async () => {
      tx.transaction.updateMany.mockResolvedValue({ count: 0 });

      expect(await repository.releaseStock(pending, releasedAt)).toBe(false);
      expect(tx.product.update).not.toHaveBeenCalled();
    });
  });
});
