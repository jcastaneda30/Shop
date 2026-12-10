import { createHash } from 'node:crypto';

/** Proves to the gateway that the amount was not changed: SHA-256 of reference + amount + currency + integrity secret. */
export const IntegritySignature = {
  sign(
    reference: string,
    amountInCents: number,
    currency: string,
    integritySecret: string,
  ): string {
    return createHash('sha256')
      .update(`${reference}${amountInCents}${currency}${integritySecret}`)
      .digest('hex');
  },
};
