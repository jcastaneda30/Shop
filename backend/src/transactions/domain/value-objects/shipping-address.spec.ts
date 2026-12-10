import { ShippingAddress } from './shipping-address';

const valid = {
  recipientName: 'Jane Doe',
  recipientPhone: '+573001234567',
  addressLine1: 'Calle 123 # 45-67',
  addressLine2: 'Apto 301',
  city: 'Medellín',
  region: 'Antioquia',
  postalCode: '050021',
  country: 'CO',
};

describe('ShippingAddress', () => {
  it('accepts a valid address, with optional fields as null when missing', () => {
    const result = ShippingAddress.create({
      ...valid,
      addressLine2: undefined,
      postalCode: undefined,
    });

    expect(result.ok && result.value.toJSON()).toEqual({
      ...valid,
      addressLine2: null,
      postalCode: null,
    });
  });

  it.each([
    ['recipientName', 'Jo'],
    ['recipientPhone', '123'],
    ['addressLine1', 'Cra'],
    ['city', 'M'],
    ['region', 'A'],
    ['postalCode', '0500'],
    ['country', 'US'],
  ])('rejects an invalid %s', (field, value) => {
    expect(ShippingAddress.create({ ...valid, [field]: value })).toEqual({
      ok: false,
      error: { code: 'INVALID_SHIPPING_ADDRESS', field },
    });
  });
});
