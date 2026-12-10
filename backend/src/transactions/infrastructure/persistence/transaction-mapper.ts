import type {
  Prisma,
  Transaction as TransactionRecord,
} from '../../../generated/prisma/client';
import { Transaction } from '../../domain/entities/transaction';
import { ShippingAddress } from '../../domain/value-objects/shipping-address';

export type TransactionRecordWithDelivery = TransactionRecord & {
  delivery: { id: string } | null;
};

export const TRANSACTION_INCLUDE = {
  delivery: { select: { id: true } },
} as const;

export const TransactionMapper = {
  /** Records come from our own database, so an invalid one is a bug, not an expected failure. */
  toDomain(record: TransactionRecordWithDelivery): Transaction {
    const shippingAddress = ShippingAddress.create({
      recipientName: record.shippingRecipientName,
      recipientPhone: record.shippingRecipientPhone,
      addressLine1: record.shippingAddressLine1,
      addressLine2: record.shippingAddressLine2,
      city: record.shippingCity,
      region: record.shippingRegion,
      postalCode: record.shippingPostalCode,
      country: record.shippingCountry,
    });
    if (!shippingAddress.ok)
      throw new Error(`Stored transaction ${record.id} has an invalid address`);
    return Transaction.restore({
      id: record.id,
      reference: record.reference,
      idempotencyKey: record.idempotencyKey,
      requestFingerprint: record.requestFingerprint,
      customerId: record.customerId,
      productId: record.productId,
      quantity: record.quantity,
      unitPriceInCents: record.unitPriceInCents,
      productAmountInCents: record.productAmountInCents,
      baseFeeInCents: record.baseFeeInCents,
      deliveryFeeInCents: record.deliveryFeeInCents,
      totalInCents: record.totalInCents,
      currency: 'COP',
      shippingAddress: shippingAddress.value,
      status: record.status,
      statusMessage: record.statusMessage,
      externalPaymentId: record.externalPaymentId,
      paymentAttemptedAt: record.paymentAttemptedAt,
      expiresAt: record.expiresAt,
      finalizedAt: record.finalizedAt,
      stockReleasedAt: record.stockReleasedAt,
      createdAt: record.createdAt,
      deliveryId: record.delivery?.id ?? null,
    });
  },

  toCreateData(
    transaction: Transaction,
  ): Prisma.TransactionUncheckedCreateInput {
    // deliveryId is read from the delivery relation, never written here.
    const { shippingAddress, deliveryId, ...props } = transaction.toProps();
    void deliveryId;
    const address = shippingAddress.toJSON();
    return {
      ...props,
      shippingRecipientName: address.recipientName,
      shippingRecipientPhone: address.recipientPhone,
      shippingAddressLine1: address.addressLine1,
      shippingAddressLine2: address.addressLine2,
      shippingCity: address.city,
      shippingRegion: address.region,
      shippingPostalCode: address.postalCode,
      shippingCountry: address.country,
    };
  },
};
