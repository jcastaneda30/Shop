import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { IdempotencyKey } from '../../../shared/infrastructure/http/idempotency-key.decorator';
import { IdempotencyKeyPipe } from '../../../shared/infrastructure/http/idempotency-key.pipe';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { CreateAndPayTransactionUseCase } from '../../application/use-cases/create-and-pay-transaction-use-case';
import { GetTransactionUseCase } from '../../application/use-cases/get-transaction-use-case';
import { CreateTransactionRequestDto } from './dto/create-transaction-request.dto';
import { TransactionResponseDto } from './dto/transaction-response.dto';

@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly createAndPay: CreateAndPayTransactionUseCase,
    private readonly getTransaction: GetTransactionUseCase,
  ) {}

  /** 201 when the transaction is created, 200 when the same Idempotency-Key and body replay it. */
  @Post()
  async create(
    @IdempotencyKey(IdempotencyKeyPipe) idempotencyKey: string,
    @Body() body: CreateTransactionRequestDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TransactionResponseDto> {
    const result = await this.createAndPay.execute({
      idempotencyKey,
      productId: body.productId,
      quantity: body.quantity,
      customerId: body.customerId,
      shippingAddress: { ...body.shippingAddress },
      payment: { ...body.payment },
    });
    return sendResult(result, ({ transaction, replayed }) => {
      response.status(replayed ? HttpStatus.OK : HttpStatus.CREATED);
      return TransactionResponseDto.from(transaction);
    });
  }

  /** Syncs a PENDING transaction with the gateway before answering (UC-08). */
  @Get(':id')
  async get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<TransactionResponseDto> {
    const result = await this.getTransaction.execute({ transactionId: id });
    return sendResult(result, (transaction) =>
      TransactionResponseDto.from(transaction),
    );
  }
}
