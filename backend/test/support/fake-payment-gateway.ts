import { err, ok, type Result } from '../../src/shared/domain/result';
import type {
  PaymentGatewayUnavailable,
  PaymentRejected,
} from '../../src/checkout/domain/errors/payment-gateway-errors';
import type {
  AcceptanceTokens,
  CreatedPayment,
  PaymentGateway,
  PaymentRequest,
  PaymentStatus,
} from '../../src/checkout/domain/ports/payment-gateway';

export const UNAVAILABLE: PaymentGatewayUnavailable = {
  code: 'PAYMENT_GATEWAY_UNAVAILABLE',
};

export const ACCEPTANCE_TOKENS: AcceptanceTokens = {
  endUserPolicy: {
    acceptanceToken: 'end-user-token',
    permalink: 'https://example.net/terms.pdf',
  },
  personalDataAuth: {
    acceptanceToken: 'personal-data-token',
    permalink: 'https://example.net/personal-data.pdf',
  },
};

export const TOKENIZATION_KEY =
  '-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END PUBLIC KEY-----';

/** Scriptable stand-in for the payment gateway, used by specs and e2e tests. It never touches the network. */
export class FakePaymentGateway implements PaymentGateway {
  acceptanceTokens: Result<AcceptanceTokens, PaymentGatewayUnavailable> =
    ok(ACCEPTANCE_TOKENS);

  failAcceptanceTokens(): void {
    this.acceptanceTokens = err(UNAVAILABLE);
  }

  getAcceptanceTokens() {
    return Promise.resolve(this.acceptanceTokens);
  }

  tokenizationKey: Result<string, PaymentGatewayUnavailable> =
    ok(TOKENIZATION_KEY);

  failTokenizationKey(): void {
    this.tokenizationKey = err(UNAVAILABLE);
  }

  getTokenizationKey() {
    return Promise.resolve(this.tokenizationKey);
  }

  readonly createdPayments: PaymentRequest[] = [];
  /** The answer to the next createPayment; by default the payment is accepted as PENDING. */
  nextPayment: Result<
    CreatedPayment,
    PaymentRejected | PaymentGatewayUnavailable
  > | null = null;

  createPayment(request: PaymentRequest) {
    this.createdPayments.push(request);
    const answer =
      this.nextPayment ??
      ok({
        externalPaymentId: `ext-${request.reference}`,
        status: 'PENDING' as const,
      });
    return Promise.resolve(answer);
  }

  /** Statuses by external payment ID. A payment without one is still PENDING. */
  readonly paymentStatuses = new Map<
    string,
    Result<PaymentStatus, PaymentGatewayUnavailable>
  >();
  readonly statusRequests: string[] = [];

  scriptStatus(
    externalPaymentId: string,
    status: PaymentStatus['status'],
    statusMessage: string | null = null,
    reference: string | null = null,
  ): void {
    this.paymentStatuses.set(
      externalPaymentId,
      ok({ status, statusMessage, reference }),
    );
  }

  getPaymentStatus(externalPaymentId: string) {
    this.statusRequests.push(externalPaymentId);
    return Promise.resolve(
      this.paymentStatuses.get(externalPaymentId) ??
        ok({
          status: 'PENDING' as const,
          statusMessage: null,
          reference: null,
        }),
    );
  }
}
