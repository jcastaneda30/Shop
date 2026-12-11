import { HttpException } from '@nestjs/common';
import { ACCEPTANCE_TOKENS } from '../../../../test/support/fake-payment-gateway';
import { err, ok } from '../../../shared/domain/result';
import type { GetCheckoutConfigUseCase } from '../../application/use-cases/get-checkout-config-use-case';
import { CheckoutController } from './checkout.controller';

describe('CheckoutController', () => {
  const getCheckoutConfig = { execute: jest.fn() };
  const controller = new CheckoutController(
    getCheckoutConfig as unknown as GetCheckoutConfigUseCase,
  );

  it('GET /checkout/config returns the config', async () => {
    const config = {
      publicKey: 'pub_test_1',
      tokenizationKey:
        '-----BEGIN PUBLIC KEY-----\nabc\n-----END PUBLIC KEY-----',
      currency: 'COP',
      baseFeeInCents: 1,
      deliveryFeeInCents: 2,
      acceptance: ACCEPTANCE_TOKENS,
    };
    getCheckoutConfig.execute.mockResolvedValue(ok(config));

    expect(await controller.config()).toEqual(config);
  });

  it('answers 502 when the gateway is unavailable', async () => {
    getCheckoutConfig.execute.mockResolvedValue(
      err({ code: 'PAYMENT_GATEWAY_UNAVAILABLE' }),
    );

    await expect(controller.config()).rejects.toMatchObject({
      status: 502,
      response: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
    } as Partial<HttpException>);
  });
});
