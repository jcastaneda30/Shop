import { Phone } from './phone';

describe('Phone', () => {
  it.each(['+573001234567', '3001234', '1234567890123456789'])(
    'accepts %p',
    (raw) => {
      const result = Phone.create(raw);

      expect(result.ok && result.value.value).toBe(raw);
    },
  );

  it.each(['123456', '+57 300 1234567', 'abc1234567', '12345678901234567890'])(
    'rejects %p',
    (raw) => {
      expect(Phone.create(raw)).toEqual({
        ok: false,
        error: { code: 'INVALID_CUSTOMER', field: 'phone' },
      });
    },
  );
});
