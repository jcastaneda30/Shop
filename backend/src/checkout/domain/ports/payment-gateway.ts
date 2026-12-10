import type { Result } from '../../../shared/domain/result';
import type { TransactionStatus } from '../../../transactions/domain/value-objects/transaction-status';
import type {
  PaymentGatewayUnavailable,
  PaymentRejected,
} from '../errors/payment-gateway-errors';

export const PAYMENT_GATEWAY = Symbol('PaymentGateway');

export type AcceptanceToken = { acceptanceToken: string; permalink: string };

/** Both must be accepted explicitly by the customer before paying. */
export type AcceptanceTokens = {
  endUserPolicy: AcceptanceToken;
  personalDataAuth: AcceptanceToken;
};

export type PaymentRequest = {
  reference: string;
  amountInCents: number;
  currency: 'COP';
  customerEmail: string;
  /** Single-use card token from the browser. Never stored or logged. */
  cardToken: string;
  installments: number;
  acceptanceToken: string;
  personalDataAuthToken: string;
};

export type PaymentStatus = {
  status: TransactionStatus;
  statusMessage: string | null;
  /** Our reference, as the gateway stored it; null if the answer did not include it. */
  reference: string | null;
};

export type CreatedPayment = {
  externalPaymentId: string;
  status: TransactionStatus;
};

export interface PaymentGateway {
  getAcceptanceTokens(): Promise<
    Result<AcceptanceTokens, PaymentGatewayUnavailable>
  >;
  /** The gateway's RSA public key, as a standard PEM, that the browser uses to encrypt the card payload. */
  getTokenizationKey(): Promise<Result<string, PaymentGatewayUnavailable>>;
  createPayment(
    request: PaymentRequest,
  ): Promise<
    Result<CreatedPayment, PaymentRejected | PaymentGatewayUnavailable>
  >;
  /** Reads the status with the private key. */
  getPaymentStatus(
    externalPaymentId: string,
  ): Promise<Result<PaymentStatus, PaymentGatewayUnavailable>>;
}
