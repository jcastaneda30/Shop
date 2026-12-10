import type { DeliveryView } from '../value-objects/delivery-view';

export const DELIVERY_REPOSITORY = Symbol('DeliveryRepository');

export interface DeliveryRepository {
  findById(id: string): Promise<DeliveryView | null>;
  findByTransactionId(transactionId: string): Promise<DeliveryView | null>;
}
