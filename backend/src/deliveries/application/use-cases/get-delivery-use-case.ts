import { err, ok, type Result } from '../../../shared/domain/result';
import type { TransactionNotFound } from '../../../transactions/domain/errors/transaction-errors';
import type { TransactionRepository } from '../../../transactions/domain/ports/transaction-repository';
import type { DeliveryNotFound } from '../../domain/errors/delivery-errors';
import type { DeliveryRepository } from '../../domain/ports/delivery-repository';
import type { DeliveryView } from '../../domain/value-objects/delivery-view';

export type GetDeliveryInput =
  | { by: 'id'; deliveryId: string }
  | { by: 'transaction'; transactionId: string };

export type GetDeliveryError = DeliveryNotFound | TransactionNotFound;

const NOT_FOUND: DeliveryNotFound = { code: 'DELIVERY_NOT_FOUND' };

/** UC-10 Get delivery, by its own ID or through its transaction. Only approved transactions have one. */
export class GetDeliveryUseCase {
  constructor(
    private readonly deliveries: DeliveryRepository,
    private readonly transactions: TransactionRepository,
  ) {}

  async execute(
    input: GetDeliveryInput,
  ): Promise<Result<DeliveryView, GetDeliveryError>> {
    if (input.by === 'id') {
      const delivery = await this.deliveries.findById(input.deliveryId);
      return delivery ? ok(delivery) : err(NOT_FOUND);
    }
    const transaction = await this.transactions.findById(input.transactionId);
    if (!transaction)
      return err({
        code: 'TRANSACTION_NOT_FOUND',
        transactionId: input.transactionId,
      });
    const delivery = await this.deliveries.findByTransactionId(
      input.transactionId,
    );
    return delivery ? ok(delivery) : err(NOT_FOUND);
  }
}
