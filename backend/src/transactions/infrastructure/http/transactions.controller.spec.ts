import { HttpException } from '@nestjs/common';
import type { Response } from 'express';
import {
  SHIPPING_ADDRESS,
  aPendingTransaction,
} from '../../../../test/support/transaction-fixtures';
import { err, ok } from '../../../shared/domain/result';
import { toTransactionView } from '../../application/transaction-view';
import type { GetTransactionUseCase } from '../../application/use-cases/get-transaction-use-case';
import type { CreateAndPayTransactionUseCase } from '../../application/use-cases/create-and-pay-transaction-use-case';
import { TransactionsController } from './transactions.controller';

describe('TransactionsController', () => {
  const createAndPay = { execute: jest.fn() };
  const getTransaction = { execute: jest.fn() };
  const controller = new TransactionsController(
    createAndPay as unknown as CreateAndPayTransactionUseCase,
    getTransaction as unknown as GetTransactionUseCase,
  );
  const body = {
    productId: 'p1',
    quantity: 2,
    customerId: 'c1',
    shippingAddress: SHIPPING_ADDRESS,
    payment: {
      cardToken: 't',
      installments: 1,
      acceptanceToken: 'a',
      personalDataAuthToken: 'b',
    },
  };
  const transaction = toTransactionView(aPendingTransaction());

  it.each([
    [false, 201],
    [true, 200],
  ])(
    'POST /transactions with replayed=%p answers %i',
    async (replayed, status) => {
      createAndPay.execute.mockResolvedValue(ok({ transaction, replayed }));
      const response = { status: jest.fn() };

      const answer = await controller.create(
        'key-1',
        body,
        response as unknown as Response,
      );

      expect(createAndPay.execute).toHaveBeenCalledWith({
        idempotencyKey: 'key-1',
        ...body,
      });
      expect(response.status).toHaveBeenCalledWith(status);
      expect(answer).toMatchObject({
        id: transaction.id,
        status: 'PENDING',
        createdAt: transaction.createdAt.toISOString(),
      });
    },
  );

  it.each([
    ['PRODUCT_NOT_FOUND', 404],
    ['CUSTOMER_NOT_FOUND', 404],
    ['INSUFFICIENT_STOCK', 409],
    ['IDEMPOTENCY_KEY_REUSED', 409],
  ])('maps %s to %i', async (code, status) => {
    createAndPay.execute.mockResolvedValue(err({ code }));

    await expect(
      controller.create('key-1', body, {
        status: jest.fn(),
      } as unknown as Response),
    ).rejects.toMatchObject({
      status,
    } as Partial<HttpException>);
  });

  it('GET /transactions/:id returns the transaction, or 404', async () => {
    getTransaction.execute.mockResolvedValueOnce(ok(transaction));
    getTransaction.execute.mockResolvedValueOnce(
      err({ code: 'TRANSACTION_NOT_FOUND' }),
    );

    expect(await controller.get(transaction.id)).toMatchObject({
      id: transaction.id,
    });
    expect(getTransaction.execute).toHaveBeenCalledWith({
      transactionId: transaction.id,
    });
    await expect(controller.get(transaction.id)).rejects.toMatchObject({
      status: 404,
    } as Partial<HttpException>);
  });
});
