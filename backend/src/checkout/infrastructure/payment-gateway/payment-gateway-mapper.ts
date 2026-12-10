import type { TransactionStatus } from '../../../transactions/domain/value-objects/transaction-status';
import type {
  AcceptanceTokens,
  CreatedPayment,
  PaymentStatus,
} from '../../domain/ports/payment-gateway';

const STATUSES: readonly string[] = [
  'PENDING',
  'APPROVED',
  'DECLINED',
  'VOIDED',
  'ERROR',
];

export const toStatus = (value: unknown): TransactionStatus | null =>
  typeof value === 'string' && STATUSES.includes(value)
    ? (value as TransactionStatus)
    : null;

// The gateway's JSON shapes live only in this folder.

type RawAcceptance = { acceptance_token: string; permalink: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isRawAcceptance = (value: unknown): value is RawAcceptance =>
  isRecord(value) &&
  typeof value.acceptance_token === 'string' &&
  typeof value.permalink === 'string';

const PEM_PUBLIC_KEY =
  /^-----BEGIN PUBLIC KEY-----\s+([A-Za-z0-9+/=\s]+?)\s*-----END PUBLIC KEY-----$/;

export const PaymentGatewayMapper = {
  /** Reads `data.presigned_acceptance` and `data.presigned_personal_data_auth` of the merchant answer. */
  toAcceptanceTokens(body: unknown): AcceptanceTokens | null {
    if (!isRecord(body) || !isRecord(body.data)) return null;
    const {
      presigned_acceptance: endUser,
      presigned_personal_data_auth: personalData,
    } = body.data;
    if (!isRawAcceptance(endUser) || !isRawAcceptance(personalData))
      return null;
    return {
      endUserPolicy: {
        acceptanceToken: endUser.acceptance_token,
        permalink: endUser.permalink,
      },
      personalDataAuth: {
        acceptanceToken: personalData.acceptance_token,
        permalink: personalData.permalink,
      },
    };
  },

  /**
   * Reads `data.publicKey`. The gateway sends the PEM on one line, with spaces
   * between the header, the body and the footer; this returns a standard PEM.
   */
  toTokenizationKey(body: unknown): string | null {
    if (!isRecord(body) || !isRecord(body.data)) return null;
    const { publicKey } = body.data;
    if (typeof publicKey !== 'string') return null;
    const match = PEM_PUBLIC_KEY.exec(publicKey.trim());
    if (!match) return null;
    const base64Body = match[1].replace(/\s+/g, '\n').trim();
    return base64Body
      ? `-----BEGIN PUBLIC KEY-----\n${base64Body}\n-----END PUBLIC KEY-----`
      : null;
  },

  /** Reads `data.id` and `data.status` of a created payment. */
  toCreatedPayment(body: unknown): CreatedPayment | null {
    if (
      !isRecord(body) ||
      !isRecord(body.data) ||
      typeof body.data.id !== 'string'
    )
      return null;
    return {
      externalPaymentId: body.data.id,
      status: toStatus(body.data.status) ?? 'PENDING',
    };
  },

  /** A short reason for a rejected request, from `error.reason` or `error.type`. */
  toRejectionReason(body: unknown, status: number): string {
    const error = isRecord(body) && isRecord(body.error) ? body.error : {};
    if (typeof error.reason === 'string') return error.reason;
    if (typeof error.type === 'string') return error.type;
    return `Rejected with HTTP ${status}`;
  },

  /** Reads `data.status`, `data.status_message` and `data.reference`. An unknown status is unreadable. */
  toPaymentStatus(body: unknown): PaymentStatus | null {
    if (!isRecord(body) || !isRecord(body.data)) return null;
    const status = toStatus(body.data.status);
    if (!status) return null;
    const { status_message: message, reference } = body.data;
    return {
      status,
      statusMessage: typeof message === 'string' ? message : null,
      reference: typeof reference === 'string' ? reference : null,
    };
  },
};
