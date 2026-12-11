import type { TransactionStatus } from '@/services/apiTypes';

const FINAL_STATUSES: readonly TransactionStatus[] = ['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'];

// PENDING is the only status that can still change.
export function isFinalStatus(status: TransactionStatus): boolean {
  return FINAL_STATUSES.includes(status);
}
