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
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ApiErrorResponses } from '../../../shared/infrastructure/http/error-response.dto';
import { IdempotencyKey } from '../../../shared/infrastructure/http/idempotency-key.decorator';
import { IdempotencyKeyPipe } from '../../../shared/infrastructure/http/idempotency-key.pipe';
import { sendResult } from '../../../shared/infrastructure/http/send-result';
import { CreateAndPayTransactionUseCase } from '../../application/use-cases/create-and-pay-transaction-use-case';
import { GetTransactionUseCase } from '../../application/use-cases/get-transaction-use-case';
import { CreateTransactionRequestDto } from './dto/create-transaction-request.dto';
import { TransactionResponseDto } from './dto/transaction-response.dto';

@ApiTags('transactions')
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly createAndPay: CreateAndPayTransactionUseCase,
    private readonly getTransaction: GetTransactionUseCase,
  ) {}

  /** 201 when the transaction is created, 200 when the same Idempotency-Key and body replay it. */
  @Post()
  @ApiOperation({
    summary: 'Create the transaction and pay it with the card token',
    description:
      'Reserves the stock, creates the transaction in PENDING and sends the payment to the payment gateway. Amounts are computed by the API, never taken from the body.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
    description:
      'UUID v4 generated once per checkout. Repeating it with the same body returns the stored transaction without paying again.',
  })
  @ApiCreatedResponse({
    type: TransactionResponseDto,
    description: 'The transaction was created.',
  })
  @ApiOkResponse({
    type: TransactionResponseDto,
    description:
      'The same Idempotency-Key and body were replayed; the stored transaction is returned.',
  })
  @ApiErrorResponses(
    'VALIDATION_ERROR',
    'IDEMPOTENCY_KEY_REQUIRED',
    'PRODUCT_NOT_FOUND',
    'CUSTOMER_NOT_FOUND',
    'INSUFFICIENT_STOCK',
    'IDEMPOTENCY_KEY_REUSED',
  )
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
  @ApiOperation({
    summary: 'Get a transaction, synced with the payment gateway if PENDING',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: TransactionResponseDto })
  @ApiErrorResponses('VALIDATION_ERROR', 'TRANSACTION_NOT_FOUND')
  async get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<TransactionResponseDto> {
    const result = await this.getTransaction.execute({ transactionId: id });
    return sendResult(result, (transaction) =>
      TransactionResponseDto.from(transaction),
    );
  }
}
