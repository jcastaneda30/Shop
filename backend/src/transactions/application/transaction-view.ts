import type { Transaction } from '../domain/entities/transaction';
import type { TransactionStatus } from '../domain/value-objects/transaction-status';

/** What a use case returns about a transaction. Internal fields (fingerprint, keys, shipping) stay out. */
export type TransactionView = {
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
  createdAt: Date;
  finalizedAt: Date | null;
};

export const toTransactionView = (
  transaction: Transaction,
): TransactionView => {
  const props = transaction.toProps();
  return {
    id: props.id,
    reference: props.reference,
    status: props.status,
    statusMessage: props.statusMessage,
    productId: props.productId,
    customerId: props.customerId,
    quantity: props.quantity,
    unitPriceInCents: props.unitPriceInCents,
    productAmountInCents: props.productAmountInCents,
    baseFeeInCents: props.baseFeeInCents,
    deliveryFeeInCents: props.deliveryFeeInCents,
    totalInCents: props.totalInCents,
    currency: props.currency,
    deliveryId: props.deliveryId,
    createdAt: props.createdAt,
    finalizedAt: props.finalizedAt,
  };
};
