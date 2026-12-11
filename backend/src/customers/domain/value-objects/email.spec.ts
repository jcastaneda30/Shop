import { Email } from './email';

describe('Email', () => {
  it('trims and lowercases', () => {
    const result = Email.create('  Jane@Example.COM ');

    expect(result.ok && result.value.value).toBe('jane@example.com');
  });

  it.each([
    '',
    'jane',
    'jane@',
    '@example.com',
    'jane @example.com',
    `${'a'.repeat(250)}@x.co`,
  ])('rejects %p', (raw) => {
    expect(Email.create(raw)).toEqual({
      ok: false,
      error: { code: 'INVALID_CUSTOMER', field: 'email' },
    });
  });
});
