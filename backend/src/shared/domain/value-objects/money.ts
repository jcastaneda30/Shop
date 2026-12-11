import { err, ok, type Result } from '../result';

export type InvalidMoney = { code: 'INVALID_MONEY'; cents: number };

/** An amount in integer cents. The shop only sells in COP. */
export class Money {
  readonly currency = 'COP' as const;

  private constructor(readonly cents: number) {}

  static fromCents(cents: number): Result<Money, InvalidMoney> {
    if (!Number.isInteger(cents) || cents < 0) {
      return err({ code: 'INVALID_MONEY', cents });
    }
    return ok(new Money(cents));
  }

  add(other: Money): Money {
    return new Money(this.cents + other.cents);
  }

  /** `times` comes from a Quantity, so it is a positive integer. */
  multiply(times: number): Money {
    return new Money(this.cents * times);
  }
}
