import { err, ok, type Result } from '../../src/shared/domain/result';
import type { PaymentGatewayUnavailable } from '../../src/checkout/domain/errors/payment-gateway-errors';
import type {
  AcceptanceTokens,
  PaymentGateway,
} from '../../src/checkout/domain/ports/payment-gateway';

export const UNAVAILABLE: PaymentGatewayUnavailable = {
  code: 'PAYMENT_GATEWAY_UNAVAILABLE',
};

export const ACCEPTANCE_TOKENS: AcceptanceTokens = {
  endUserPolicy: {
    acceptanceToken: 'end-user-token',
    permalink: 'https://example.net/terms.pdf',
  },
  personalDataAuth: {
    acceptanceToken: 'personal-data-token',
    permalink: 'https://example.net/personal-data.pdf',
  },
};

/** Scriptable stand-in for the payment gateway, used by specs and e2e tests. It never touches the network. */
export class FakePaymentGateway implements PaymentGateway {
  acceptanceTokens: Result<AcceptanceTokens, PaymentGatewayUnavailable> =
    ok(ACCEPTANCE_TOKENS);

  failAcceptanceTokens(): void {
    this.acceptanceTokens = err(UNAVAILABLE);
  }

  getAcceptanceTokens() {
    return Promise.resolve(this.acceptanceTokens);
  }
}
