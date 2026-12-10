import type {
  Delivery as DeliveryRecord,
  Transaction as TransactionRecord,
} from '../../../generated/prisma/client';
import type { DeliveryView } from '../../domain/value-objects/delivery-view';

export type DeliveryRecordWithTransaction = DeliveryRecord & {
  transaction: TransactionRecord;
};

export const DeliveryMapper = {
  /** The address is the shipping snapshot stored on the transaction. */
  toView(record: DeliveryRecordWithTransaction): DeliveryView {
    const { transaction } = record;
    return {
      id: record.id,
      transactionId: record.transactionId,
      status: record.status,
      shippingAddress: {
        recipientName: transaction.shippingRecipientName,
        recipientPhone: transaction.shippingRecipientPhone,
        addressLine1: transaction.shippingAddressLine1,
        addressLine2: transaction.shippingAddressLine2,
        city: transaction.shippingCity,
        region: transaction.shippingRegion,
        postalCode: transaction.shippingPostalCode,
        country: transaction.shippingCountry,
      },
      createdAt: record.createdAt,
      shippedAt: record.shippedAt,
      deliveredAt: record.deliveredAt,
    };
  },
};
