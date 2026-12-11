import { ApiProperty } from '@nestjs/swagger';
import { maskPhone } from '../../../../customers/domain/services/contact-masking';
import type { DeliveryStatus } from '../../../domain/entities/delivery';
import type { DeliveryView } from '../../../domain/value-objects/delivery-view';

const DELIVERY_STATUSES = Object.keys({
  PENDING: true,
  IN_TRANSIT: true,
  DELIVERED: true,
} satisfies Record<DeliveryStatus, true>);

export class DeliveryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  transactionId: string;

  @ApiProperty({ enum: DELIVERY_STATUSES })
  status: DeliveryStatus;

  @ApiProperty({ example: 'Ana María Pérez' })
  recipientName: string;

  /** Always masked: only the last 4 digits are shown. */
  @ApiProperty({ example: '*********4567', description: 'Masked.' })
  recipientPhone: string;

  @ApiProperty({ example: 'Calle 10 # 20-30' })
  addressLine1: string;

  @ApiProperty({ type: String, nullable: true, example: 'Apto 501' })
  addressLine2: string | null;

  @ApiProperty({ example: 'Medellín' })
  city: string;

  @ApiProperty({ example: 'Antioquia' })
  region: string;

  @ApiProperty({ type: String, nullable: true, example: '050021' })
  postalCode: string | null;

  @ApiProperty({ example: 'CO' })
  country: string;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  shippedAt: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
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
