import type { TransactionView } from '../../../application/transaction-view';
import type { TransactionStatus } from '../../../domain/value-objects/transaction-status';

export class TransactionResponseDto {
  id: string;
  reference: string;
  status: TransactionStatus;
  statusMessage: string | null;
  productId: string;
  customerId: string;
  quantity: number;
  unitPriceInCents: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: 'COP';
  deliveryId: string | null;
  createdAt: string;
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
