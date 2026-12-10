import { TransactionReference } from './transaction-reference';

describe('TransactionReference', () => {
  it('is TX-<yyyyMMdd>-<12 random base32 chars>', () => {
    const reference = TransactionReference.generate(
      { uuid: () => 'unused', randomBase32: (length) => 'A'.repeat(length) },
      { now: () => new Date('2026-12-10T23:30:00Z') },
    );

    expect(reference).toBe('TX-20261210-AAAAAAAAAAAA');
  });
});
