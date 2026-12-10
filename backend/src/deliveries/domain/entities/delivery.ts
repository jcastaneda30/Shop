import { err, ok, type Result } from '../../../shared/domain/result';
import type { Transaction } from '../../../transactions/domain/entities/transaction';
import type { DeliveryNotAllowed } from '../errors/delivery-errors';

export type DeliveryStatus = 'PENDING' | 'IN_TRANSIT' | 'DELIVERED';

/** The shipment of an approved purchase. Its address is the transaction's shipping snapshot. */
export type Delivery = {
  readonly id: string;
  readonly transactionId: string;
  readonly status: DeliveryStatus;
  readonly createdAt: Date;
};

export const Delivery = {
  /** Only an APPROVED transaction gets a delivery, and it starts PENDING (preparing the shipment). */
  createFor(
    transaction: Transaction,
    id: string,
    now: Date,
  ): Result<Delivery, DeliveryNotAllowed> {
    if (transaction.status !== 'APPROVED') {
      return err({
        code: 'DELIVERY_NOT_ALLOWED',
        transactionId: transaction.id,
      });
    }
    return ok({
      id,
      transactionId: transaction.id,
      status: 'PENDING',
      createdAt: now,
    });
  },
};
