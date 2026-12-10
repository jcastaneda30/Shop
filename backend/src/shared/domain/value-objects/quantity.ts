import { err, ok, type Result } from '../result';

export const MAX_UNITS_PER_PURCHASE = 10;

export type InvalidQuantity = { code: 'INVALID_QUANTITY'; units: number };

/** Units of one product in one purchase: an integer from 1 to MAX_UNITS_PER_PURCHASE. */
export class Quantity {
  private constructor(readonly units: number) {}

  static create(units: number): Result<Quantity, InvalidQuantity> {
    if (
      !Number.isInteger(units) ||
      units < 1 ||
      units > MAX_UNITS_PER_PURCHASE
    ) {
      return err({ code: 'INVALID_QUANTITY', units });
    }
    return ok(new Quantity(units));
  }
}
