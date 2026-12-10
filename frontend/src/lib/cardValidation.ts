// Card checks run in the browser only. Card data never leaves the card form except
// encrypted, to the payment gateway (see docs/card-data-security.md).

export type CardBrand = 'visa' | 'mastercard' | 'unknown';

export type CardFields = {
  number: string;
  expiry: string;
  cvc: string;
  holder: string;
};

export type CardErrors = Partial<Record<keyof CardFields, string>>;

const MAX_CARD_DIGITS = 19;
const VALID_LENGTHS: Record<Exclude<CardBrand, 'unknown'>, number[]> = {
  visa: [13, 16, 19],
  mastercard: [16],
};
const EXPIRY_PATTERN = /^(0[1-9]|1[0-2])\/(\d{2})$/;
const HOLDER_PATTERN = /^[\p{L} ]{3,60}$/u;

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function detectBrand(number: string): CardBrand {
  const digits = onlyDigits(number);
  if (/^4/.test(digits)) {
    return 'visa';
  }
  const firstTwo = Number(digits.slice(0, 2));
  const firstFour = Number(digits.slice(0, 4));
  if ((firstTwo >= 51 && firstTwo <= 55) || (digits.length >= 4 && firstFour >= 2221 && firstFour <= 2720)) {
    return 'mastercard';
  }
  return 'unknown';
}

export function isValidLuhn(number: string): boolean {
  if (!/^[\d ]+$/.test(number)) {
    return false;
  }
  const digits = onlyDigits(number);
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return digits.length > 0 && sum % 10 === 0;
}

function parseExpiry(expiry: string): { month: number; year: number } | null {
  const match = EXPIRY_PATTERN.exec(expiry);
  return match ? { month: Number(match[1]), year: 2000 + Number(match[2]) } : null;
}

// A card is valid until the last day of its expiration month.
export function isValidExpiry(expiry: string, today: Date): boolean {
  const parsed = parseExpiry(expiry);
  if (!parsed) {
    return false;
  }
  const firstDayAfterExpiry = new Date(parsed.year, parsed.month, 1);
  return today < firstDayAfterExpiry;
}

export function isValidCvc(cvc: string): boolean {
  return /^\d{3}$/.test(cvc);
}

export function isValidHolder(holder: string): boolean {
  return HOLDER_PATTERN.test(holder.trim());
}

function numberError(number: string): string | undefined {
  const digits = onlyDigits(number);
  if (digits.length === 0) {
    return 'Enter the card number';
  }
  const brand = detectBrand(digits);
  if (brand === 'unknown') {
    return 'Only VISA and MasterCard are accepted';
  }
  if (!VALID_LENGTHS[brand].includes(digits.length) || !isValidLuhn(number)) {
    return 'Enter a valid card number';
  }
  return undefined;
}

function expiryError(expiry: string, today: Date): string | undefined {
  if (expiry.trim() === '') {
    return 'Enter the expiration date';
  }
  if (!parseExpiry(expiry)) {
    return 'Use the MM/YY format';
  }
  return isValidExpiry(expiry, today) ? undefined : 'The card has expired';
}

function holderError(holder: string): string | undefined {
  if (holder.trim() === '') {
    return 'Enter the name on the card';
  }
  return isValidHolder(holder) ? undefined : 'Use 3 to 60 letters and spaces';
}

export function validateCard(fields: CardFields, today: Date): CardErrors {
  const errors: CardErrors = {
    number: numberError(fields.number),
    expiry: expiryError(fields.expiry, today),
    cvc: isValidCvc(fields.cvc) ? undefined : 'Enter the 3-digit security code',
    holder: holderError(fields.holder),
  };
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message !== undefined));
}

export function formatCardNumber(value: string): string {
  return onlyDigits(value)
    .slice(0, MAX_CARD_DIGITS)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

// Inserts the slash after the month while typing, and lets the customer delete it.
export function formatExpiry(value: string, previous = ''): string {
  const digits = onlyDigits(value).slice(0, 4);
  const isDeletingSlash = previous.endsWith('/') && value.length < previous.length;
  if (digits.length < 2 || (digits.length === 2 && isDeletingSlash)) {
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}
