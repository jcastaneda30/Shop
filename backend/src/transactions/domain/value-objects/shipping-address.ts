import { err, ok, type Result } from '../../../shared/domain/result';
import type { InvalidShippingAddress } from '../errors/transaction-errors';

export type ShippingAddressProps = {
  recipientName: string;
  recipientPhone: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  region: string;
  postalCode: string | null;
  country: string;
};

type ShippingAddressInput = Omit<
  ShippingAddressProps,
  'addressLine2' | 'postalCode'
> & {
  addressLine2?: string | null;
  postalCode?: string | null;
};

const lengthBetween = (min: number, max: number) => (value: string) =>
  value.length >= min && value.length <= max;

// The same rules as the request DTO, enforced again so the domain never holds an invalid address.
const RULES: Record<keyof ShippingAddressProps, (value: string) => boolean> = {
  recipientName: lengthBetween(3, 120),
  recipientPhone: (value) => /^\+?\d{7,19}$/.test(value),
  addressLine1: lengthBetween(5, 200),
  addressLine2: lengthBetween(0, 200),
  city: lengthBetween(2, 100),
  region: lengthBetween(2, 100),
  postalCode: (value) => /^\d{6}$/.test(value),
  country: (value) => value === 'CO',
};

/** Snapshot of where a purchase is shipped. It is stored on the transaction. */
export class ShippingAddress {
  private constructor(private readonly props: ShippingAddressProps) {}

  static create(
    input: ShippingAddressInput,
  ): Result<ShippingAddress, InvalidShippingAddress> {
    const props: ShippingAddressProps = {
      ...input,
      addressLine2: input.addressLine2 ?? null,
      postalCode: input.postalCode ?? null,
    };
    for (const field of Object.keys(RULES) as (keyof ShippingAddressProps)[]) {
      const value = props[field];
      if (value !== null && !RULES[field](value)) {
        return err({ code: 'INVALID_SHIPPING_ADDRESS', field });
      }
    }
    return ok(new ShippingAddress(props));
  }

  toJSON(): ShippingAddressProps {
    return { ...this.props };
  }
}
