import { SQSClient } from '@aws-sdk/client-sqs';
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
import { HandlePaymentEventUseCase } from '../application/use-cases/handle-payment-event-use-case';
import { ReleaseStockUseCase } from '../application/use-cases/release-stock-use-case';
import {
  PAYMENT_EVENT_VERIFIER,
  type PaymentEventVerifier,
} from '../domain/ports/payment-event-verifier';
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepository,
} from '../domain/ports/transaction-repository';
import { TransactionsController } from './http/transactions.controller';
import { ChecksumPaymentEventVerifier } from './messaging/checksum-payment-event-verifier';
import { SqsPaymentEventsConsumer } from './messaging/sqs-payment-events-consumer';
import { StockReleaseScheduler } from './scheduling/stock-release-scheduler';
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
    {
      provide: PAYMENT_EVENT_VERIFIER,
      useFactory: (config: AppConfig) =>
        new ChecksumPaymentEventVerifier(config.paymentGateway.eventsSecret),
      inject: [APP_CONFIG],
    },
    {
      provide: HandlePaymentEventUseCase,
      useFactory: (
        verifier: PaymentEventVerifier,
        transactions: TransactionRepository,
        gateway: PaymentGateway,
        finalize: FinalizeTransactionUseCase,
      ) =>
        new HandlePaymentEventUseCase(
          verifier,
          transactions,
          gateway,
          finalize,
        ),
      inject: [
        PAYMENT_EVENT_VERIFIER,
        TRANSACTION_REPOSITORY,
        PAYMENT_GATEWAY,
        FinalizeTransactionUseCase,
      ],
    },
    {
      provide: SqsPaymentEventsConsumer,
      // Credentials come from the SDK's default chain: env vars locally, the task role on ECS.
      useFactory: (config: AppConfig, handle: HandlePaymentEventUseCase) =>
        new SqsPaymentEventsConsumer(
          new SQSClient({
            region: config.aws.region,
            endpoint: config.aws.endpointUrl,
          }),
          config.aws.paymentEventsQueueUrl,
          handle,
        ),
      inject: [APP_CONFIG, HandlePaymentEventUseCase],
    },
    {
      provide: ReleaseStockUseCase,
      useFactory: (
        transactions: TransactionRepository,
        finalize: FinalizeTransactionUseCase,
        config: AppConfig,
      ) =>
        new ReleaseStockUseCase(
          transactions,
          finalize,
          config.transactionTtlMinutes,
        ),
      inject: [TRANSACTION_REPOSITORY, FinalizeTransactionUseCase, APP_CONFIG],
    },
    {
      provide: StockReleaseScheduler,
      useFactory: (
        releaseStock: ReleaseStockUseCase,
        clock: Clock,
        config: AppConfig,
      ) =>
        new StockReleaseScheduler(
          releaseStock,
          clock,
          config.stockReleaseIntervalMs,
        ),
      inject: [ReleaseStockUseCase, CLOCK, APP_CONFIG],
    },
  ],
  exports: [TRANSACTION_REPOSITORY, FinalizeTransactionUseCase],
})
export class TransactionsModule {}
