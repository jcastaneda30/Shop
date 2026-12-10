export const FEE_POLICY = Symbol('FeePolicy');

/** Fees added to every purchase, in cents. The delivery fee is flat per purchase. */
export type FeePolicy = {
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
};
