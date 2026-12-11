import type { FeePolicy } from '../../../products/domain/ports/fee-policy';
import { andThenAsync, map, type Result } from '../../../shared/domain/result';
import type { PaymentGatewayUnavailable } from '../../domain/errors/payment-gateway-errors';
import type {
  AcceptanceTokens,
  PaymentGateway,
} from '../../domain/ports/payment-gateway';

export type GetCheckoutConfigOutput = {
  publicKey: string;
  tokenizationKey: string;
  currency: 'COP';
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  acceptance: AcceptanceTokens;
};

export type GetCheckoutConfigError = PaymentGatewayUnavailable;

/** UC-04 Checkout config: what the frontend needs to tokenize the card and show the terms. Nothing here is secret. */
export class GetCheckoutConfigUseCase {
  constructor(
    private readonly gateway: PaymentGateway,
    private readonly publicKey: string,
    private readonly fees: FeePolicy,
  ) {}

  async execute(): Promise<
    Result<GetCheckoutConfigOutput, GetCheckoutConfigError>
  > {
    return andThenAsync(
      await this.gateway.getAcceptanceTokens(),
      async (acceptance) =>
        map(await this.gateway.getTokenizationKey(), (tokenizationKey) => ({
          publicKey: this.publicKey,
          tokenizationKey,
          currency: 'COP' as const,
          baseFeeInCents: this.fees.baseFeeInCents,
          deliveryFeeInCents: this.fees.deliveryFeeInCents,
          acceptance,
        })),
    );
  }
}
