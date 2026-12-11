import { createHash } from 'node:crypto';

export const EVENTS_SECRET = 'test_events_secret';

type EventFields = {
  id?: string;
  reference?: string;
  status?: string;
  timestamp?: number;
  secret?: string;
};

/** A `transaction.updated` event signed like the gateway signs it: SHA-256 of the signed values, the timestamp and the secret. */
export function aSignedPaymentEvent(fields: EventFields = {}) {
  const transaction = {
    id: fields.id ?? 'ext-1',
    reference: fields.reference ?? 'TX-20261210-AAAAAAAAAAAA',
    status: fields.status ?? 'APPROVED',
    amount_in_cents: 51300000,
  };
  const timestamp = fields.timestamp ?? 1796896800;
  const properties = [
    'transaction.id',
    'transaction.status',
    'transaction.amount_in_cents',
  ];
  const checksum = createHash('sha256')
    .update(
      `${transaction.id}${transaction.status}${transaction.amount_in_cents}${timestamp}${fields.secret ?? EVENTS_SECRET}`,
    )
    .digest('hex');
  return {
    event: 'transaction.updated',
    data: { transaction },
    environment: 'test',
    signature: { properties, checksum },
    timestamp,
    sent_at: '2026-12-10T10:00:00.000Z',
  };
}
