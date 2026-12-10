import { Injectable } from '@nestjs/common';
import type { InsufficientStock } from '../../../products/domain/errors/product-errors';
import { err, ok, type Result } from '../../../shared/domain/result';
import { isUniqueViolation } from '../../../shared/infrastructure/prisma/prisma-errors';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import type { Transaction } from '../../domain/entities/transaction';
import type {
  DuplicateIdempotencyKey,
  TransactionAlreadyFinalized,
} from '../../domain/errors/transaction-errors';
import type {
  ExpiryCutoffs,
  FinalizeTransaction,
  TransactionRepository,
} from '../../domain/ports/transaction-repository';
import {
  FAILED_STATUSES,
  type TransactionStatus,
} from '../../domain/value-objects/transaction-status';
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

  async findByReference(reference: string): Promise<Transaction | null> {
    const record = await this.prisma.transaction.findUnique({
      where: { reference },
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

  async finalize(
    input: FinalizeTransaction,
  ): Promise<Result<Transaction, TransactionAlreadyFinalized>> {
    return this.prisma.$transaction(async (tx) => {
      // Conditional on PENDING: a status synced twice (polling and webhook) changes once.
      const { count } = await tx.transaction.updateMany({
        where: { id: input.transactionId, status: 'PENDING' },
        data: {
          status: input.status,
          statusMessage: input.statusMessage,
          finalizedAt: input.finalizedAt,
        },
      });
      if (count === 0) {
        return err<TransactionAlreadyFinalized>({
          code: 'TRANSACTION_ALREADY_FINALIZED',
          transactionId: input.transactionId,
        });
      }
      // The stock is not touched: it stays reserved for APPROVED, and UC-12 returns it otherwise.
      if (input.delivery) {
        await tx.delivery.create({
          data: {
            id: input.delivery.id,
            transactionId: input.delivery.transactionId,
            status: input.delivery.status,
            createdAt: input.delivery.createdAt,
          },
        });
      }
      const record = await tx.transaction.findUnique({
        where: { id: input.transactionId },
        include: TRANSACTION_INCLUDE,
      });
      // The row was just updated inside this database transaction, so it exists.
      return ok(TransactionMapper.toDomain(record!));
    });
  }

  async findExpiredPending(
    { now, attemptedBefore }: ExpiryCutoffs,
    limit: number,
  ): Promise<Transaction[]> {
    const records = await this.prisma.transaction.findMany({
      where: {
        status: 'PENDING',
        externalPaymentId: null,
        expiresAt: { lt: now },
        OR: [
          { paymentAttemptedAt: null },
          { expiresAt: { lt: attemptedBefore } },
        ],
      },
      orderBy: { expiresAt: 'asc' },
      take: limit,
      include: TRANSACTION_INCLUDE,
    });
    return records.map((record) => TransactionMapper.toDomain(record));
  }

  async findFailedWithUnreleasedStock(limit: number): Promise<Transaction[]> {
    // Served by the partial index transaction_unreleased_failed_idx.
    const records = await this.prisma.transaction.findMany({
      where: { status: { in: [...FAILED_STATUSES] }, stockReleasedAt: null },
      take: limit,
      include: TRANSACTION_INCLUDE,
    });
    return records.map((record) => TransactionMapper.toDomain(record));
  }

  async releaseStock(
    transaction: Transaction,
    releasedAt: Date,
  ): Promise<boolean> {
    const { id, productId, quantity } = transaction.toProps();
    return this.prisma.$transaction(async (tx) => {
      // Conditional on stockReleasedAt being null: of several concurrent runs, only one returns the units.
      const { count } = await tx.transaction.updateMany({
        where: {
          id,
          status: { in: [...FAILED_STATUSES] },
          stockReleasedAt: null,
        },
        data: { stockReleasedAt: releasedAt },
      });
      if (count === 0) return false;
      await tx.product.update({
        where: { id: productId },
        data: { stock: { increment: quantity } },
      });
      return true;
    });
  }
}
