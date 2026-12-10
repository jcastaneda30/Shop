import { Module } from '@nestjs/common';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../../checkout/domain/ports/payment-gateway';
import { CheckoutModule } from '../../checkout/infrastructure/checkout.module';
import {
  CUSTOMER_REPOSITORY,
  type CustomerRepository,
} from '../../customers/domain/ports/customer-repository';
import { CustomersModule } from '../../customers/infrastructure/customers.module';
import {
  FEE_POLICY,
  type FeePolicy,
} from '../../products/domain/ports/fee-policy';
import {
  PRODUCT_REPOSITORY,
  type ProductRepository,
} from '../../products/domain/ports/product-repository';
import { ProductsModule } from '../../products/infrastructure/products.module';
import { CLOCK, type Clock } from '../../shared/domain/ports/clock';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared/domain/ports/id-generator';
import {
  APP_CONFIG,
  type AppConfig,
} from '../../shared/infrastructure/config/app-config';
import { CryptoIdGenerator } from '../../shared/infrastructure/ids/crypto-id-generator';
import { FinalizeTransactionUseCase } from '../application/use-cases/finalize-transaction-use-case';
import { GetTransactionUseCase } from '../application/use-cases/get-transaction-use-case';
import { CreateAndPayTransactionUseCase } from '../application/use-cases/create-and-pay-transaction-use-case';
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepository,
} from '../domain/ports/transaction-repository';
import { TransactionsController } from './http/transactions.controller';
import { PrismaTransactionRepository } from './persistence/prisma-transaction-repository';

@Module({
  imports: [ProductsModule, CustomersModule, CheckoutModule],
  controllers: [TransactionsController],
  providers: [
    { provide: TRANSACTION_REPOSITORY, useClass: PrismaTransactionRepository },
    { provide: ID_GENERATOR, useClass: CryptoIdGenerator },
    {
      provide: FinalizeTransactionUseCase,
      useFactory: (
        transactions: TransactionRepository,
        clock: Clock,
        ids: IdGenerator,
      ) => new FinalizeTransactionUseCase(transactions, clock, ids),
      inject: [TRANSACTION_REPOSITORY, CLOCK, ID_GENERATOR],
    },
    {
      provide: GetTransactionUseCase,
      useFactory: (
        transactions: TransactionRepository,
        gateway: PaymentGateway,
        finalize: FinalizeTransactionUseCase,
      ) => new GetTransactionUseCase(transactions, gateway, finalize),
      inject: [
        TRANSACTION_REPOSITORY,
        PAYMENT_GATEWAY,
        FinalizeTransactionUseCase,
      ],
    },
    {
      provide: CreateAndPayTransactionUseCase,
      useFactory: (
        transactions: TransactionRepository,
        products: ProductRepository,
        customers: CustomerRepository,
        gateway: PaymentGateway,
        fees: FeePolicy,
        clock: Clock,
        ids: IdGenerator,
        config: AppConfig,
      ) =>
        new CreateAndPayTransactionUseCase({
          transactions,
          products,
          customers,
          gateway,
          fees,
          clock,
          ids,
          transactionTtlMinutes: config.transactionTtlMinutes,
        }),
      inject: [
        TRANSACTION_REPOSITORY,
        PRODUCT_REPOSITORY,
        CUSTOMER_REPOSITORY,
        PAYMENT_GATEWAY,
        FEE_POLICY,
        CLOCK,
        ID_GENERATOR,
        APP_CONFIG,
      ],
    },
  ],
  exports: [TRANSACTION_REPOSITORY, FinalizeTransactionUseCase],
})
export class TransactionsModule {}
