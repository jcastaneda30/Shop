import { Module } from '@nestjs/common';
import {
  FEE_POLICY,
  type FeePolicy,
} from '../../products/domain/ports/fee-policy';
import { ProductsModule } from '../../products/infrastructure/products.module';
import { CLOCK, type Clock } from '../../shared/domain/ports/clock';
import {
  APP_CONFIG,
  type AppConfig,
} from '../../shared/infrastructure/config/app-config';
import { SystemClock } from '../../shared/infrastructure/clock/system-clock';
import { GetCheckoutConfigUseCase } from '../application/use-cases/get-checkout-config-use-case';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../domain/ports/payment-gateway';
import { CheckoutController } from './http/checkout.controller';
import { PaymentGatewayAdapter } from './payment-gateway/payment-gateway-adapter';
import { PaymentGatewayHttpClient } from './payment-gateway/payment-gateway-http-client';

@Module({
  imports: [ProductsModule],
  controllers: [CheckoutController],
  providers: [
    { provide: CLOCK, useClass: SystemClock },
    {
      provide: PAYMENT_GATEWAY,
      useFactory: (config: AppConfig, clock: Clock) =>
        new PaymentGatewayAdapter(
          new PaymentGatewayHttpClient(config.paymentGateway),
          clock,
          config.paymentGateway.integritySecret,
        ),
      inject: [APP_CONFIG, CLOCK],
    },
    {
      provide: GetCheckoutConfigUseCase,
      useFactory: (
        gateway: PaymentGateway,
        config: AppConfig,
        fees: FeePolicy,
      ) =>
        new GetCheckoutConfigUseCase(
          gateway,
          config.paymentGateway.publicKey,
          fees,
        ),
      inject: [PAYMENT_GATEWAY, APP_CONFIG, FEE_POLICY],
    },
  ],
  exports: [PAYMENT_GATEWAY, CLOCK],
})
export class CheckoutModule {}
