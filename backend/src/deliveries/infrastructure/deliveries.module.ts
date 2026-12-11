import { Module } from '@nestjs/common';
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepository,
} from '../../transactions/domain/ports/transaction-repository';
import { TransactionsModule } from '../../transactions/infrastructure/transactions.module';
import { GetDeliveryUseCase } from '../application/use-cases/get-delivery-use-case';
import {
  DELIVERY_REPOSITORY,
  type DeliveryRepository,
} from '../domain/ports/delivery-repository';
import { DeliveriesController } from './http/deliveries.controller';
import { PrismaDeliveryRepository } from './persistence/prisma-delivery-repository';

@Module({
  imports: [TransactionsModule],
  controllers: [DeliveriesController],
  providers: [
    { provide: DELIVERY_REPOSITORY, useClass: PrismaDeliveryRepository },
    {
      provide: GetDeliveryUseCase,
      useFactory: (
        deliveries: DeliveryRepository,
        transactions: TransactionRepository,
      ) => new GetDeliveryUseCase(deliveries, transactions),
      inject: [DELIVERY_REPOSITORY, TRANSACTION_REPOSITORY],
    },
  ],
})
export class DeliveriesModule {}
