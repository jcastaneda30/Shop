import type { Result } from '../../../shared/domain/result';
import type { PaymentGatewayUnavailable } from '../errors/payment-gateway-errors';

export const PAYMENT_GATEWAY = Symbol('PaymentGateway');

export type AcceptanceToken = { acceptanceToken: string; permalink: string };

/** Both must be accepted explicitly by the customer before paying. */
export type AcceptanceTokens = {
  endUserPolicy: AcceptanceToken;
  personalDataAuth: AcceptanceToken;
};

export interface PaymentGateway {
  getAcceptanceTokens(): Promise<
    Result<AcceptanceTokens, PaymentGatewayUnavailable>
  >;
}
