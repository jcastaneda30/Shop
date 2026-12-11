import {
  aSignedPaymentEvent,
  EVENTS_SECRET,
} from '../../../../test/support/payment-event-fixtures';
import { ChecksumPaymentEventVerifier } from './checksum-payment-event-verifier';

describe('ChecksumPaymentEventVerifier', () => {
  const verifier = new ChecksumPaymentEventVerifier(EVENTS_SECRET);
  const invalid = { ok: false, error: { code: 'INVALID_PAYMENT_EVENT' } };

  it('accepts a correctly signed event', () => {
    const result = verifier.verify(JSON.stringify(aSignedPaymentEvent()));

    expect(result).toEqual({
      ok: true,
      value: {
        externalPaymentId: 'ext-1',
        reference: 'TX-20261210-AAAAAAAAAAAA',
        status: 'APPROVED',
      },
    });
  });

  it.each([
    [
      'a signed value changed after signing',
      () => {
        const event = aSignedPaymentEvent();
        event.data.transaction.status = 'DECLINED';
        return JSON.stringify(event);
      },
    ],
    [
      'a checksum made with another secret',
      () => JSON.stringify(aSignedPaymentEvent({ secret: 'other' })),
    ],
    [
      'a checksum of another length',
      () => {
        const event = aSignedPaymentEvent();
        event.signature.checksum = 'abc';
        return JSON.stringify(event);
      },
    ],
    [
      'a missing reference',
      () => {
        const event: Record<string, unknown> = aSignedPaymentEvent();
        event.data = { transaction: { id: 'ext-1', status: 'APPROVED' } };
        return JSON.stringify(event);
      },
    ],
    [
      'a missing signature',
      () => JSON.stringify({ ...aSignedPaymentEvent(), signature: undefined }),
    ],
    [
      'an unknown status',
      () => JSON.stringify(aSignedPaymentEvent({ status: 'WHATEVER' })),
    ],
    [
      'an unknown event type',
      () =>
        JSON.stringify({
          ...aSignedPaymentEvent(),
          event: 'payment_link.updated',
        }),
    ],
    ['invalid JSON', () => '{not json'],
  ])('rejects %s', (_case, rawEvent) => {
    expect(verifier.verify(rawEvent())).toMatchObject(invalid);
  });
});
