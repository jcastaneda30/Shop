import type { GetCheckoutConfigOutput } from '../../../application/use-cases/get-checkout-config-use-case';

export class AcceptanceTokenResponseDto {
  acceptanceToken: string;
  permalink: string;
}

export class AcceptanceResponseDto {
  endUserPolicy: AcceptanceTokenResponseDto;
  personalDataAuth: AcceptanceTokenResponseDto;
}

export class CheckoutConfigResponseDto {
  publicKey: string;
  tokenizationKey: string;
  currency: 'COP';
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  acceptance: AcceptanceResponseDto;

  static from(config: GetCheckoutConfigOutput): CheckoutConfigResponseDto {
    const token = ({
      acceptanceToken,
      permalink,
    }: AcceptanceTokenResponseDto) => ({ acceptanceToken, permalink });
    return Object.assign(new CheckoutConfigResponseDto(), {
      publicKey: config.publicKey,
      tokenizationKey: config.tokenizationKey,
      currency: config.currency,
      baseFeeInCents: config.baseFeeInCents,
      deliveryFeeInCents: config.deliveryFeeInCents,
      acceptance: {
        endUserPolicy: token(config.acceptance.endUserPolicy),
        personalDataAuth: token(config.acceptance.personalDataAuth),
      },
    });
  }
}
