import { MAX_UNITS_PER_PURCHASE, Quantity } from './quantity';

describe('Quantity', () => {
  it.each([1, MAX_UNITS_PER_PURCHASE])('accepts %i', (units) => {
    const result = Quantity.create(units);

    expect(result.ok && result.value.units).toBe(units);
  });

  it.each([0, 1.5, 11, -1])('rejects %p', (units) => {
    expect(Quantity.create(units)).toEqual({
      ok: false,
      error: { code: 'INVALID_QUANTITY', units },
    });
  });
});
