import { Money } from '../../../shared/domain/value-objects/money';
import { Quantity } from '../../../shared/domain/value-objects/quantity';
import { calculatePurchase } from './pricing';

describe('calculatePurchase', () => {
  it('adds the base fee and one delivery fee to the product amount', () => {
    const unitPrice = Money.fromCents(25000000);
    const quantity = Quantity.create(2);
    if (!unitPrice.ok || !quantity.ok) throw new Error('setup');

    expect(
      calculatePurchase(unitPrice.value, quantity.value, {
        baseFeeInCents: 300000,
        deliveryFeeInCents: 1000000,
      }),
    ).toEqual({
      unitPriceInCents: 25000000,
      productAmountInCents: 50000000,
      baseFeeInCents: 300000,
      deliveryFeeInCents: 1000000,
      totalInCents: 51300000,
    });
  });
});
