import { Logger } from '@nestjs/common';
import type { Clock } from '../../../shared/domain/ports/clock';
import { err, ok, type Result } from '../../../shared/domain/result';
import type { AppConfig } from '../../../shared/infrastructure/config/app-config';
import type {
  PaymentGatewayUnavailable,
  PaymentRejected,
} from '../../domain/errors/payment-gateway-errors';
import type {
  AcceptanceTokens,
  CreatedPayment,
  PaymentGateway,
  PaymentRequest,
  PaymentStatus,
} from '../../domain/ports/payment-gateway';
import { IntegritySignature } from './integrity-signature';
import type { PaymentGatewayHttpClient } from './payment-gateway-http-client';
import { PaymentGatewayMapper } from './payment-gateway-mapper';

// The tokenization key changes rarely; acceptance tokens are never cached (see getAcceptanceTokens).
const TOKENIZATION_KEY_CACHE_MS = 5 * 60 * 1000;
const UNAVAILABLE: PaymentGatewayUnavailable = {
  code: 'PAYMENT_GATEWAY_UNAVAILABLE',
};

/** Implements the PaymentGateway port with HTTP calls to the gateway's sandbox. */
export class PaymentGatewayAdapter implements PaymentGateway {
  private readonly logger = new Logger(PaymentGatewayAdapter.name);
  private tokenizationKeyCache: { key: string; expiresAt: number } | null =
    null;

  constructor(
    private readonly http: PaymentGatewayHttpClient,
    private readonly clock: Clock,
    private readonly integritySecret: AppConfig['paymentGateway']['integritySecret'],
  ) {}

  async getAcceptanceTokens(): Promise<
    Result<AcceptanceTokens, PaymentGatewayUnavailable>
  > {
    // Not cached: the gateway accepts each acceptance token for one payment only, so every
    // checkout needs fresh ones (a reused token is rejected with 422).
    const response = await this.http.get(
      '/merchants/info',
      'public-key-header',
    );
    if (!response.ok || response.value.status !== 200) return err(UNAVAILABLE);
    const tokens = PaymentGatewayMapper.toAcceptanceTokens(response.value.body);
    if (!tokens) {
      this.logger.warn('Unexpected merchant answer from the payment gateway');
      return err(UNAVAILABLE);
    }
    return ok(tokens);
  }

  async getTokenizationKey(): Promise<
    Result<string, PaymentGatewayUnavailable>
  > {
    const nowMs = this.clock.now().getTime();
    if (
      this.tokenizationKeyCache &&
      nowMs < this.tokenizationKeyCache.expiresAt
    ) {
      return ok(this.tokenizationKeyCache.key);
    }
    const response = await this.http.get(
      '/tokens/keys/tokenization',
      'public-bearer',
    );
    if (!response.ok || response.value.status !== 200) return err(UNAVAILABLE);
    const key = PaymentGatewayMapper.toTokenizationKey(response.value.body);
    if (!key) {
      this.logger.warn(
        'Unexpected tokenization key answer from the payment gateway',
      );
      return err(UNAVAILABLE);
    }
    this.tokenizationKeyCache = {
      key,
      expiresAt: nowMs + TOKENIZATION_KEY_CACHE_MS,
    };
    return ok(key);
  }

  async createPayment(
    request: PaymentRequest,
  ): Promise<
    Result<CreatedPayment, PaymentRejected | PaymentGatewayUnavailable>
  > {
    const response = await this.http.post('/transactions', 'private-bearer', {
      acceptance_token: request.acceptanceToken,
      accept_personal_auth: request.personalDataAuthToken,
      amount_in_cents: request.amountInCents,
      currency: request.currency,
      customer_email: request.customerEmail,
      reference: request.reference,
      signature: IntegritySignature.sign(
        request.reference,
        request.amountInCents,
        request.currency,
        this.integritySecret,
      ),
      // The docs show both CARD and TARJETA; CARD is the documented type for card tokens.
      payment_method: {
        type: 'CARD',
        token: request.cardToken,
        installments: request.installments,
      },
    });
    if (!response.ok) return err(UNAVAILABLE);
    const { status, body } = response.value;
    if (status >= 400 && status < 500) {
      this.logger.warn(
        `Payment ${request.reference} rejected with HTTP ${status}`,
      );
      return err({
        code: 'PAYMENT_REJECTED',
        reason: PaymentGatewayMapper.toRejectionReason(body, status),
      });
    }
    const payment =
      status < 300 ? PaymentGatewayMapper.toCreatedPayment(body) : null;
    return payment ? ok(payment) : err(UNAVAILABLE);
  }

  async getPaymentStatus(
    externalPaymentId: string,
  ): Promise<Result<PaymentStatus, PaymentGatewayUnavailable>> {
    const response = await this.http.get(
      `/transactions/${encodeURIComponent(externalPaymentId)}`,
      'private-bearer',
    );
    if (!response.ok || response.value.status !== 200) return err(UNAVAILABLE);
    const payment = PaymentGatewayMapper.toPaymentStatus(response.value.body);
    return payment ? ok(payment) : err(UNAVAILABLE);
  }
}
