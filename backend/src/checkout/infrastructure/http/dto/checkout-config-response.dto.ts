import { ApiProperty } from '@nestjs/swagger';
import type { GetCheckoutConfigOutput } from '../../../application/use-cases/get-checkout-config-use-case';

export class AcceptanceTokenResponseDto {
  @ApiProperty({ description: 'Send it back in POST /transactions.' })
  acceptanceToken: string;

  @ApiProperty({ description: 'The document the customer accepts.' })
  permalink: string;
}

export class AcceptanceResponseDto {
  @ApiProperty({ type: AcceptanceTokenResponseDto })
  endUserPolicy: AcceptanceTokenResponseDto;

  @ApiProperty({ type: AcceptanceTokenResponseDto })
  personalDataAuth: AcceptanceTokenResponseDto;
}

export class CheckoutConfigResponseDto {
  @ApiProperty({ description: 'Public key of the payment gateway sandbox.' })
  publicKey: string;

  @ApiProperty({ description: 'Key the browser uses to tokenize the card.' })
  tokenizationKey: string;

  @ApiProperty({ enum: ['COP'] })
  currency: 'COP';

  @ApiProperty({ example: 300000 })
  baseFeeInCents: number;

  @ApiProperty({ example: 1000000 })
  deliveryFeeInCents: number;

  @ApiProperty({ type: AcceptanceResponseDto })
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
