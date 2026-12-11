const VISIBLE_PHONE_DIGITS = 4;

/** `jane@example.com` → `j***@example.com`. A one-letter local part is fully hidden. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  const domain = email.slice(at);
  return local.length <= 1 ? `*${domain}` : `${local[0]}***${domain}`;
}

/** Every character but the last 4 becomes `*`. A phone of 4 characters or less is fully hidden. */
export function maskPhone(phone: string): string {
  if (phone.length <= VISIBLE_PHONE_DIGITS) return '*'.repeat(phone.length);
  return (
    '*'.repeat(phone.length - VISIBLE_PHONE_DIGITS) +
    phone.slice(-VISIBLE_PHONE_DIGITS)
  );
}
