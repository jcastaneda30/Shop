import { ApiProperty } from '@nestjs/swagger';
import type { TransactionView } from '../../../application/transaction-view';
import type { TransactionStatus } from '../../../domain/value-objects/transaction-status';

const TRANSACTION_STATUSES = Object.keys({
  PENDING: true,
  APPROVED: true,
  DECLINED: true,
  VOIDED: true,
  ERROR: true,
} satisfies Record<TransactionStatus, true>);

export class TransactionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'Reference sent to the payment gateway.' })
  reference: string;

  @ApiProperty({
    enum: TRANSACTION_STATUSES,
    description: 'PENDING until the payment gateway answers; then final.',
  })
  status: TransactionStatus;

  @ApiProperty({ type: String, nullable: true })
  statusMessage: string | null;

  @ApiProperty({ format: 'uuid' })
  productId: string;

  @ApiProperty({ format: 'uuid' })
  customerId: string;

  @ApiProperty({ example: 2 })
  quantity: number;

  @ApiProperty({ example: 25000000 })
  unitPriceInCents: number;

  @ApiProperty({ example: 50000000 })
  productAmountInCents: number;

  @ApiProperty({ example: 300000 })
  baseFeeInCents: number;

  @ApiProperty({ example: 1000000 })
  deliveryFeeInCents: number;

  @ApiProperty({ example: 51300000 })
  totalInCents: number;

  @ApiProperty({ enum: ['COP'] })
  currency: 'COP';

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Set once the transaction is APPROVED.',
  })
  deliveryId: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  finalizedAt: string | null;

  static from(transaction: TransactionView): TransactionResponseDto {
    return Object.assign(new TransactionResponseDto(), {
      id: transaction.id,
      reference: transaction.reference,
      status: transaction.status,
      statusMessage: transaction.statusMessage,
      productId: transaction.productId,
      customerId: transaction.customerId,
      quantity: transaction.quantity,
      unitPriceInCents: transaction.unitPriceInCents,
      productAmountInCents: transaction.productAmountInCents,
      baseFeeInCents: transaction.baseFeeInCents,
      deliveryFeeInCents: transaction.deliveryFeeInCents,
      totalInCents: transaction.totalInCents,
      currency: transaction.currency,
      deliveryId: transaction.deliveryId,
      createdAt: transaction.createdAt.toISOString(),
      finalizedAt: transaction.finalizedAt?.toISOString() ?? null,
    });
  }
}
