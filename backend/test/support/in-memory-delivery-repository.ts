import type { DeliveryRepository } from '../../src/deliveries/domain/ports/delivery-repository';
import type { DeliveryView } from '../../src/deliveries/domain/value-objects/delivery-view';

export class InMemoryDeliveryRepository implements DeliveryRepository {
  constructor(private readonly deliveries: DeliveryView[] = []) {}

  findById(id: string) {
    return Promise.resolve(
      this.deliveries.find((delivery) => delivery.id === id) ?? null,
    );
  }

  findByTransactionId(transactionId: string) {
    return Promise.resolve(
      this.deliveries.find(
        (delivery) => delivery.transactionId === transactionId,
      ) ?? null,
    );
  }
}
