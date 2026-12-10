import {
  toShippingAddress,
  trimCustomer,
  validateCustomer,
  validateShippingAddress,
  type CustomerDraft,
  type ShippingAddressDraft,
} from './formValidation';

const customer: CustomerDraft = { fullName: 'Jane Doe', email: 'jane@example.com', phone: '+573001234567' };

const shipping: ShippingAddressDraft = {
  recipientName: 'Jane Doe',
  recipientPhone: '+573001234567',
  addressLine1: 'Calle 123 # 45-67',
  addressLine2: '',
  city: 'Medellín',
  region: 'Antioquia',
  postalCode: '',
  country: 'CO',
};

describe('validateCustomer', () => {
  it('accepts a valid customer', () => {
    expect(validateCustomer(customer)).toEqual({});
  });

  it.each([
    ['fullName', 'Al', 'Enter 3 to 120 characters'],
    ['fullName', '  Al  ', 'Enter 3 to 120 characters'],
    ['fullName', 'A'.repeat(121), 'Enter 3 to 120 characters'],
    ['email', 'jane', 'Enter a valid email'],
    ['email', 'jane@example', 'Enter a valid email'],
    ['email', `${'a'.repeat(250)}@example.com`, 'Enter a valid email'],
    ['phone', '300 123', 'Enter 7 to 19 digits, optionally starting with +'],
    ['phone', '123456', 'Enter 7 to 19 digits, optionally starting with +'],
    ['phone', '+'.concat('1'.repeat(20)), 'Enter 7 to 19 digits, optionally starting with +'],
  ] as const)('rejects %s "%s"', (field, value, message) => {
    expect(validateCustomer({ ...customer, [field]: value })[field]).toBe(message);
  });

  it('accepts a phone without the plus sign and surrounding spaces in the email', () => {
    expect(validateCustomer({ ...customer, phone: '3001234567', email: ' jane@example.com ' })).toEqual({});
  });
});

describe('validateShippingAddress', () => {
  it('accepts a valid address without the optional fields', () => {
    expect(validateShippingAddress(shipping)).toEqual({});
  });

  it('accepts the optional fields when they are valid', () => {
    expect(validateShippingAddress({ ...shipping, addressLine2: 'Apto 301', postalCode: '050021' })).toEqual({});
  });

  it.each([
    ['recipientName', 'Al', 'Enter 3 to 120 characters'],
    ['recipientPhone', 'phone', 'Enter 7 to 19 digits, optionally starting with +'],
    ['addressLine1', 'Cl 1', 'Enter 5 to 200 characters'],
    ['addressLine2', 'A'.repeat(201), 'Enter up to 200 characters'],
    ['city', 'M', 'Enter 2 to 100 characters'],
    ['region', 'A'.repeat(101), 'Enter 2 to 100 characters'],
    ['postalCode', '0500', 'Enter 6 digits'],
  ] as const)('rejects %s "%s"', (field, value, message) => {
    expect(validateShippingAddress({ ...shipping, [field]: value })[field]).toBe(message);
  });
});

describe('trimCustomer', () => {
  it('trims every field', () => {
    expect(trimCustomer({ fullName: ' Jane Doe ', email: ' jane@example.com ', phone: ' +573001234567 ' })).toEqual(
      customer,
    );
  });
});

describe('toShippingAddress', () => {
  it('trims the fields and leaves out empty optional ones', () => {
    expect(toShippingAddress({ ...shipping, city: ' Medellín ' })).toEqual({
      recipientName: 'Jane Doe',
      recipientPhone: '+573001234567',
      addressLine1: 'Calle 123 # 45-67',
      city: 'Medellín',
      region: 'Antioquia',
      country: 'CO',
    });
  });

  it('keeps optional fields that have a value', () => {
    expect(toShippingAddress({ ...shipping, addressLine2: 'Apto 301', postalCode: '050021' })).toMatchObject({
      addressLine2: 'Apto 301',
      postalCode: '050021',
    });
  });
});
