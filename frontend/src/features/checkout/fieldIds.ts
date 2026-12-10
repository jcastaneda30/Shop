// Input ids, in the order of the form, so submit can focus the first invalid field.
export const CUSTOMER_FIELD_IDS = {
  fullName: 'customer-full-name',
  email: 'customer-email',
  phone: 'customer-phone',
} as const;

export const SHIPPING_FIELD_IDS = {
  recipientName: 'shipping-recipient-name',
  recipientPhone: 'shipping-recipient-phone',
  addressLine1: 'shipping-address-line1',
  addressLine2: 'shipping-address-line2',
  city: 'shipping-city',
  region: 'shipping-region',
  postalCode: 'shipping-postal-code',
} as const;

export const CARD_FIELD_IDS = {
  number: 'card-number',
  expiry: 'card-expiry',
  cvc: 'card-cvc',
  holder: 'card-holder',
} as const;
