export type TransactionStatus =
  'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

/** Every status but PENDING is final: a final transaction never changes again. */
export type FinalStatus = Exclude<TransactionStatus, 'PENDING'>;

export const FAILED_STATUSES = [
  'DECLINED',
  'VOIDED',
  'ERROR',
] as const satisfies FinalStatus[];

export const isFinalStatus = (
  status: TransactionStatus,
): status is FinalStatus => status !== 'PENDING';
