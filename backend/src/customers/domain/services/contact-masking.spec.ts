import { maskEmail, maskPhone } from './contact-masking';

describe('contact masking', () => {
  it.each([
    ['jane@example.com', 'j***@example.com'],
    ['j@example.com', '*@example.com'],
  ])('masks the email %s', (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });

  it.each([
    ['+573001234567', '*********4567'],
    ['3001234', '***1234'],
    ['1234', '****'],
  ])('masks the phone %s keeping only the last 4', (phone, masked) => {
    expect(maskPhone(phone)).toBe(masked);
  });
});
