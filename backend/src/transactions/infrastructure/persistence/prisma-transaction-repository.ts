import { Injectable } from '@nestjs/common';
import type { InsufficientStock } from '../../../products/domain/errors/product-errors';
import { err, ok, type Result } from '../../../shared/domain/result';
import { isUniqueViolation } from '../../../shared/infrastructure/prisma/prisma-errors';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { Transaction } from '../../domain/entities/transaction';
import type { DuplicateIdempotencyKey } from '../../domain/errors/transaction-errors';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import type { TransactionStatus } from '../../domain/value-objects/transaction-status';
import { TRANSACTION_INCLUDE, TransactionMapper } from './transaction-mapper';

@Injectable()
export class PrismaTransactionRepository implements TransactionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Transaction | null> {
    const record = await this.prisma.transaction.findUnique({
      where: { id },
      include: TRANSACTION_INCLUDE,
    });
    return record && TransactionMapper.toDomain(record);
  }

  async findByIdempotencyKey(key: string): Promise<Transaction | null> {
    const record = await this.prisma.transaction.findUnique({
      where: { idempotencyKey: key },
      include: TRANSACTION_INCLUDE,
    });
    return record && TransactionMapper.toDomain(record);
  }

  async reserveStockAndCreate(
    transaction: Transaction,
  ): Promise<Result<Transaction, InsufficientStock | DuplicateIdempotencyKey>> {
    const { productId, quantity, idempotencyKey } = transaction.toProps();
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Conditional decrement: concurrent purchases can never take the stock below zero.
        const reserved = await tx.product.updateMany({
          where: { id: productId, isActive: true, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });
        if (reserved.count === 0) {
          const product = await tx.product.findUnique({
            where: { id: productId },
            select: { stock: true },
          });
          return err<InsufficientStock>({
            code: 'INSUFFICIENT_STOCK',
            availableStock: product?.stock ?? 0,
          });
        }
        const record = await tx.transaction.create({
          data: TransactionMapper.toCreateData(transaction),
          include: TRANSACTION_INCLUDE,
        });
        return ok(TransactionMapper.toDomain(record));
      });
    } catch (error) {
      // The whole database transaction rolled back, the reservation included.
      if (
        isUniqueViolation(error) &&
        (await this.findByIdempotencyKey(idempotencyKey))
      ) {
        return err({ code: 'DUPLICATE_IDEMPOTENCY_KEY' });
      }
      throw error;
    }
  }

  async save(
    transaction: Transaction,
    expectedStatus: TransactionStatus,
  ): Promise<boolean> {
    const props = transaction.toProps();
    const { count } = await this.prisma.transaction.updateMany({
      where: { id: props.id, status: expectedStatus },
      data: {
        status: props.status,
        statusMessage: props.statusMessage,
        externalPaymentId: props.externalPaymentId,
        paymentAttemptedAt: props.paymentAttemptedAt,
        finalizedAt: props.finalizedAt,
      },
    });
    return count === 1;
  }
}
