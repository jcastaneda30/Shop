import type { QuotePurchaseOutput } from '../../../application/use-cases/quote-purchase-use-case';

export class QuoteResponseDto {
  productId: string;
  quantity: number;
  availableStock: number;
  unitPriceInCents: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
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
