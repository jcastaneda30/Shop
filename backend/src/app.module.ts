import { Module } from '@nestjs/common';
import { CheckoutModule } from './checkout/infrastructure/checkout.module';
import { DeliveriesModule } from './deliveries/infrastructure/deliveries.module';
import { CustomersModule } from './customers/infrastructure/customers.module';
import { HealthController } from './health/health.controller';
import { ProductsModule } from './products/infrastructure/products.module';
import { ConfigModule } from './shared/infrastructure/config/config.module';
import { PrismaModule } from './shared/infrastructure/prisma/prisma.module';
import { TransactionsModule } from './transactions/infrastructure/transactions.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    ProductsModule,
    CheckoutModule,
    CustomersModule,
    TransactionsModule,
    DeliveriesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
