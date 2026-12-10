import type { Money } from '../../../shared/domain/value-objects/money';
import type { Quantity } from '../../../shared/domain/value-objects/quantity';
import type { FeePolicy } from '../ports/fee-policy';

export type PurchaseAmounts = {
  unitPriceInCents: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
};

/**
 * The only place where purchase amounts are calculated. The quote (UC-03) and
 * the charge (UC-07) both use it, so the summary and the payment always agree.
 */
export function calculatePurchase(
  unitPrice: Money,
  quantity: Quantity,
  fees: FeePolicy,
): PurchaseAmounts {
  const productAmount = unitPrice.multiply(quantity.units);
  return {
    unitPriceInCents: unitPrice.cents,
    productAmountInCents: productAmount.cents,
    baseFeeInCents: fees.baseFeeInCents,
    deliveryFeeInCents: fees.deliveryFeeInCents,
    totalInCents:
      productAmount.cents + fees.baseFeeInCents + fees.deliveryFeeInCents,
  };
}
