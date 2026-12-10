import { maskPhone } from '../../../../customers/domain/services/contact-masking';
import type { DeliveryStatus } from '../../../domain/entities/delivery';
import type { DeliveryView } from '../../../domain/value-objects/delivery-view';

export class DeliveryResponseDto {
  id: string;
  transactionId: string;
  status: DeliveryStatus;
  recipientName: string;
  /** Always masked: only the last 4 digits are shown. */
  recipientPhone: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  region: string;
  postalCode: string | null;
  country: string;
  createdAt: string;
  shippedAt: string | null;
  deliveredAt: string | null;

  static from(delivery: DeliveryView): DeliveryResponseDto {
    const address = delivery.shippingAddress;
    return Object.assign(new DeliveryResponseDto(), {
      id: delivery.id,
      transactionId: delivery.transactionId,
      status: delivery.status,
      recipientName: address.recipientName,
      recipientPhone: maskPhone(address.recipientPhone),
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2,
      city: address.city,
      region: address.region,
      postalCode: address.postalCode,
      country: address.country,
      createdAt: delivery.createdAt.toISOString(),
      shippedAt: delivery.shippedAt?.toISOString() ?? null,
      deliveredAt: delivery.deliveredAt?.toISOString() ?? null,
    });
  }
}
