import { Logger } from '@nestjs/common';
import type { Clock } from '../../../shared/domain/ports/clock';
import { err, ok, type Result } from '../../../shared/domain/result';
import type { PaymentGatewayUnavailable } from '../../domain/errors/payment-gateway-errors';
import type {
  AcceptanceTokens,
  PaymentGateway,
} from '../../domain/ports/payment-gateway';
import type { PaymentGatewayHttpClient } from './payment-gateway-http-client';
import { PaymentGatewayMapper } from './payment-gateway-mapper';

const ACCEPTANCE_CACHE_MS = 5 * 60 * 1000;
const UNAVAILABLE: PaymentGatewayUnavailable = {
  code: 'PAYMENT_GATEWAY_UNAVAILABLE',
};

/** Implements the PaymentGateway port with HTTP calls to the gateway's sandbox. */
export class PaymentGatewayAdapter implements PaymentGateway {
  private readonly logger = new Logger(PaymentGatewayAdapter.name);
  private acceptanceCache: {
    tokens: AcceptanceTokens;
    expiresAt: number;
  } | null = null;

  constructor(
    private readonly http: PaymentGatewayHttpClient,
    private readonly clock: Clock,
  ) {}

  async getAcceptanceTokens(): Promise<
    Result<AcceptanceTokens, PaymentGatewayUnavailable>
  > {
    // Cached so that every checkout page view does not call the gateway.
    const nowMs = this.clock.now().getTime();
    if (this.acceptanceCache && nowMs < this.acceptanceCache.expiresAt) {
      return ok(this.acceptanceCache.tokens);
    }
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
    this.acceptanceCache = { tokens, expiresAt: nowMs + ACCEPTANCE_CACHE_MS };
    return ok(tokens);
  }
}
