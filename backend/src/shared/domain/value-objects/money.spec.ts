import { Money } from './money';

describe('Money', () => {
  it('holds integer cents in COP', () => {
    const result = Money.fromCents(2500);

    expect(result.ok && result.value.cents).toBe(2500);
    expect(result.ok && result.value.currency).toBe('COP');
  });

  it.each([-1, 10.5, Number.NaN])('rejects %p cents', (cents) => {
    expect(Money.fromCents(cents)).toEqual({
      ok: false,
      error: { code: 'INVALID_MONEY', cents },
    });
  });

  it('adds and multiplies', () => {
    const price = Money.fromCents(25000000);
    const fee = Money.fromCents(300000);
    if (!price.ok || !fee.ok) throw new Error('setup');

    expect(price.value.multiply(2).add(fee.value).cents).toBe(50300000);
  });
});
