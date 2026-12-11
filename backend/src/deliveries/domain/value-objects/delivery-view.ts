import type { ShippingAddressProps } from '../../../transactions/domain/value-objects/shipping-address';
import type { DeliveryStatus } from '../entities/delivery';

/** Read model: a delivery with the shipping address of its transaction. */
export type DeliveryView = {
  id: string;
  transactionId: string;
  status: DeliveryStatus;
  shippingAddress: ShippingAddressProps;
  createdAt: Date;
  shippedAt: Date | null;
  deliveredAt: Date | null;
};
