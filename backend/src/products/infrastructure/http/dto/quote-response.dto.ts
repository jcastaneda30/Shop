import { ApiProperty } from '@nestjs/swagger';
import type { QuotePurchaseOutput } from '../../../application/use-cases/quote-purchase-use-case';

export class QuoteResponseDto {
  @ApiProperty({ format: 'uuid' })
  productId: string;

  @ApiProperty({ example: 2 })
  quantity: number;

  @ApiProperty({ example: 12 })
  availableStock: number;

  @ApiProperty({ example: 25000000 })
  unitPriceInCents: number;

  @ApiProperty({ example: 50000000 })
  productAmountInCents: number;

  @ApiProperty({ example: 300000 })
  baseFeeInCents: number;

  @ApiProperty({ example: 1000000 })
  deliveryFeeInCents: number;

  @ApiProperty({ example: 51300000 })
  totalInCents: number;

  @ApiProperty({ enum: ['COP'] })
  currency: 'COP';

  static from(quote: QuotePurchaseOutput): QuoteResponseDto {
    return Object.assign(new QuoteResponseDto(), {
      productId: quote.productId,
      quantity: quote.quantity,
      availableStock: quote.availableStock,
      unitPriceInCents: quote.unitPriceInCents,
      productAmountInCents: quote.productAmountInCents,
      baseFeeInCents: quote.baseFeeInCents,
      deliveryFeeInCents: quote.deliveryFeeInCents,
      totalInCents: quote.totalInCents,
      currency: quote.currency,
    });
  }
}
