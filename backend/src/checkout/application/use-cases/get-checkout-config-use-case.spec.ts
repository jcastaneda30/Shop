import {
  ACCEPTANCE_TOKENS,
  FakePaymentGateway,
  TOKENIZATION_KEY,
} from '../../../../test/support/fake-payment-gateway';
import { GetCheckoutConfigUseCase } from './get-checkout-config-use-case';

describe('GetCheckoutConfigUseCase', () => {
  const fees = { baseFeeInCents: 300000, deliveryFeeInCents: 1000000 };

  it('returns the public key, the fees and both acceptance tokens', async () => {
    const useCase = new GetCheckoutConfigUseCase(
      new FakePaymentGateway(),
      'pub_test_1',
      fees,
    );

    expect(await useCase.execute()).toEqual({
      ok: true,
      value: {
        publicKey: 'pub_test_1',
        tokenizationKey: TOKENIZATION_KEY,
        currency: 'COP',
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1000000,
        acceptance: ACCEPTANCE_TOKENS,
      },
    });
  });

  it('returns PAYMENT_GATEWAY_UNAVAILABLE when the tokenization key fails', async () => {
    const gateway = new FakePaymentGateway();
    gateway.failTokenizationKey();

    expect(
      await new GetCheckoutConfigUseCase(gateway, 'pub_test_1', fees).execute(),
    ).toEqual({
      ok: false,
      error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
    });
  });

  it('returns PAYMENT_GATEWAY_UNAVAILABLE when the gateway fails', async () => {
    const gateway = new FakePaymentGateway();
    gateway.failAcceptanceTokens();

    expect(
      await new GetCheckoutConfigUseCase(gateway, 'pub_test_1', fees).execute(),
    ).toEqual({
      ok: false,
      error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
    });
  });
});
