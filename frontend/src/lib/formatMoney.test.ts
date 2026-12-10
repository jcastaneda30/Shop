import { formatMoney } from './formatMoney';

describe('formatMoney', () => {
  it('formats cents as Colombian pesos without decimals', () => {
    expect(formatMoney(25000000)).toBe('$\u00a0250.000');
  });

  it('formats zero', () => {
    expect(formatMoney(0)).toBe('$\u00a00');
  });

  it('formats a total with thousands separators', () => {
    expect(formatMoney(51300000)).toBe('$\u00a0513.000');
  });

  it('rounds cents to the nearest peso', () => {
    expect(formatMoney(123456750)).toBe('$\u00a01.234.568');
  });
});
