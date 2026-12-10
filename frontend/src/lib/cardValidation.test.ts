import {
  detectBrand,
  formatCardNumber,
  formatExpiry,
  isValidCvc,
  isValidExpiry,
  isValidHolder,
  isValidLuhn,
  validateCard,
  type CardFields,
} from './cardValidation';

const VISA = '4242 4242 4242 4242';
const MASTERCARD = '5555 5555 5555 4444';
const MASTERCARD_2_SERIES = '2223 0031 2200 3222';

const validCard: CardFields = { number: VISA, expiry: '12/29', cvc: '123', holder: 'Jane Doe' };
const today = new Date(2026, 11, 10);

describe('detectBrand', () => {
  it.each([
    ['4', 'visa'],
    [VISA, 'visa'],
    [MASTERCARD, 'mastercard'],
    ['51', 'mastercard'],
    ['5500', 'mastercard'],
    [MASTERCARD_2_SERIES, 'mastercard'],
    ['2221', 'mastercard'],
    ['2720', 'mastercard'],
    ['2220', 'unknown'],
    ['2721', 'unknown'],
    ['5600', 'unknown'],
    ['3782 822463 10005', 'unknown'],
    ['6011 1111 1111 1117', 'unknown'],
    ['', 'unknown'],
  ])('%s is %s', (number, brand) => {
    expect(detectBrand(number)).toBe(brand);
  });
});

describe('isValidLuhn', () => {
  it.each([VISA, MASTERCARD, MASTERCARD_2_SERIES])('accepts %s', (number) => {
    expect(isValidLuhn(number)).toBe(true);
  });

  it.each(['4242 4242 4242 4241', '5555 5555 5555 4445', '', 'abcd'])('rejects %s', (number) => {
    expect(isValidLuhn(number)).toBe(false);
  });
});

describe('isValidExpiry', () => {
  it('accepts a date in the future', () => {
    expect(isValidExpiry('01/27', today)).toBe(true);
  });

  it('accepts the current month until its last day', () => {
    expect(isValidExpiry('12/26', new Date(2026, 11, 31, 23, 59))).toBe(true);
  });

  it('rejects the month on the first day of the next month', () => {
    expect(isValidExpiry('11/26', new Date(2026, 11, 1))).toBe(false);
  });

  it.each(['13/27', '00/27', '1/27', '12/2027', '12-27', ''])('rejects the malformed %s', (expiry) => {
    expect(isValidExpiry(expiry, today)).toBe(false);
  });
});

describe('isValidCvc', () => {
  it('accepts exactly 3 digits', () => {
    expect(isValidCvc('123')).toBe(true);
  });

  it.each(['12', '1234', '12a', ''])('rejects %s', (cvc) => {
    expect(isValidCvc(cvc)).toBe(false);
  });
});

describe('isValidHolder', () => {
  it.each(['Jane Doe', 'José Ñandú', 'Ann'])('accepts %s', (holder) => {
    expect(isValidHolder(holder)).toBe(true);
  });

  it.each(['', '  ', 'Al', 'Jane D0e', 'Jane-Doe!', 'A'.repeat(61)])('rejects "%s"', (holder) => {
    expect(isValidHolder(holder)).toBe(false);
  });
});

describe('validateCard', () => {
  it('returns no errors for a valid VISA and a valid MasterCard', () => {
    expect(validateCard(validCard, today)).toEqual({});
    expect(validateCard({ ...validCard, number: MASTERCARD }, today)).toEqual({});
  });

  it('rejects any brand other than VISA and MasterCard', () => {
    expect(validateCard({ ...validCard, number: '3782 822463 10005' }, today).number).toBe(
      'Only VISA and MasterCard are accepted',
    );
  });

  it('rejects a number that fails Luhn', () => {
    expect(validateCard({ ...validCard, number: '4242 4242 4242 4241' }, today).number).toBe(
      'Enter a valid card number',
    );
  });

  it('rejects a MasterCard with the wrong length', () => {
    expect(validateCard({ ...validCard, number: '5555 5555 5555 44' }, today).number).toBe(
      'Enter a valid card number',
    );
  });

  it('returns a message for every empty field', () => {
    expect(validateCard({ number: '', expiry: '', cvc: '', holder: '' }, today)).toEqual({
      number: 'Enter the card number',
      expiry: 'Enter the expiration date',
      cvc: 'Enter the 3-digit security code',
      holder: 'Enter the name on the card',
    });
  });

  it('tells a malformed expiry from an expired one', () => {
    expect(validateCard({ ...validCard, expiry: '13/29' }, today).expiry).toBe('Use the MM/YY format');
    expect(validateCard({ ...validCard, expiry: '01/20' }, today).expiry).toBe('The card has expired');
  });

  it('explains what a holder name may contain', () => {
    expect(validateCard({ ...validCard, holder: 'J4ne' }, today).holder).toBe(
      'Use 3 to 60 letters and spaces',
    );
  });
});

describe('formatCardNumber', () => {
  it('groups the digits in blocks of 4 and drops anything else', () => {
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('4242-42a')).toBe('4242 42');
  });

  it('keeps at most 19 digits', () => {
    expect(formatCardNumber('1'.repeat(25)).replaceAll(' ', '')).toHaveLength(19);
  });
});

describe('formatExpiry', () => {
  it('inserts the slash after the month', () => {
    expect(formatExpiry('1229')).toBe('12/29');
    expect(formatExpiry('12')).toBe('12/');
    expect(formatExpiry('1')).toBe('1');
  });

  it('lets the slash be deleted', () => {
    expect(formatExpiry('12/')).toBe('12/');
    expect(formatExpiry('12', '12/')).toBe('12');
  });

  it('keeps at most 4 digits', () => {
    expect(formatExpiry('12/2930')).toBe('12/29');
  });
});
