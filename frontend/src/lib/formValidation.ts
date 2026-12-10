import type { CustomerInput, ShippingAddress } from '@/services/apiTypes';

// The same rules as the contract DTOs (CreateCustomerRequestDto, ShippingAddressDto), so the
// backend never rejects what the form accepted.

export type CustomerDraft = {
  fullName: string;
  email: string;
  phone: string;
};

// What the customer typed. Optional fields are empty strings here and are left out of the
// request when they are empty.
export type ShippingAddressDraft = {
  recipientName: string;
  recipientPhone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
  country: 'CO';
};

export type FieldErrors<Fields> = Partial<Record<keyof Fields, string>>;

const PHONE_PATTERN = /^\+?\d{7,19}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const POSTAL_CODE_PATTERN = /^\d{6}$/;
const MAX_EMAIL_LENGTH = 254;
const PHONE_MESSAGE = 'Enter 7 to 19 digits, optionally starting with +';

function lengthError(value: string, min: number, max: number): string | undefined {
  const length = value.trim().length;
  return length >= min && length <= max ? undefined : `Enter ${min} to ${max} characters`;
}

function phoneError(value: string): string | undefined {
  return PHONE_PATTERN.test(value.trim()) ? undefined : PHONE_MESSAGE;
}

function compact<Fields>(errors: FieldErrors<Fields>): FieldErrors<Fields> {
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as FieldErrors<Fields>;
}

export function validateCustomer(customer: CustomerDraft): FieldErrors<CustomerDraft> {
  const email = customer.email.trim();
  return compact<CustomerDraft>({
    fullName: lengthError(customer.fullName, 3, 120),
    email: EMAIL_PATTERN.test(email) && email.length <= MAX_EMAIL_LENGTH ? undefined : 'Enter a valid email',
    phone: phoneError(customer.phone),
  });
}

export function validateShippingAddress(address: ShippingAddressDraft): FieldErrors<ShippingAddressDraft> {
  const postalCode = address.postalCode.trim();
  return compact<ShippingAddressDraft>({
    recipientName: lengthError(address.recipientName, 3, 120),
    recipientPhone: phoneError(address.recipientPhone),
    addressLine1: lengthError(address.addressLine1, 5, 200),
    addressLine2: address.addressLine2.trim().length <= 200 ? undefined : 'Enter up to 200 characters',
    city: lengthError(address.city, 2, 100),
    region: lengthError(address.region, 2, 100),
    postalCode: postalCode === '' || POSTAL_CODE_PATTERN.test(postalCode) ? undefined : 'Enter 6 digits',
  });
}

export function trimCustomer(customer: CustomerDraft): CustomerInput {
  return {
    fullName: customer.fullName.trim(),
    email: customer.email.trim(),
    phone: customer.phone.trim(),
  };
}

export function toShippingAddress(address: ShippingAddressDraft): ShippingAddress {
  const addressLine2 = address.addressLine2.trim();
  const postalCode = address.postalCode.trim();
  return {
    recipientName: address.recipientName.trim(),
    recipientPhone: address.recipientPhone.trim(),
    addressLine1: address.addressLine1.trim(),
    ...(addressLine2 ? { addressLine2 } : {}),
    city: address.city.trim(),
    region: address.region.trim(),
    ...(postalCode ? { postalCode } : {}),
    country: address.country,
  };
}
