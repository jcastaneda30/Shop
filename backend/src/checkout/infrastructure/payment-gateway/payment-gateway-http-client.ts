import { Logger } from '@nestjs/common';
import { err, ok, type Result } from '../../../shared/domain/result';
import type { AppConfig } from '../../../shared/infrastructure/config/app-config';

export const PAYMENT_GATEWAY_TIMEOUT_MS = 10_000;

/** How a request authenticates: the public key in a header, or a key as a bearer token. */
export type GatewayAuth =
  'public-key-header' | 'public-bearer' | 'private-bearer';

export type GatewayResponse = { status: number; body: unknown };

/** The request never reached an answer we can read: network error, timeout or a body that is not JSON. */
export type GatewayNetworkFailure = { code: 'NETWORK_FAILURE' };

/**
 * Thin wrapper over fetch. It returns every HTTP answer, 4xx and 5xx included,
 * so the adapter decides what each status means. It logs only the method,
 * path and status: never bodies, tokens or keys.
 */
export class PaymentGatewayHttpClient {
  private readonly logger = new Logger(PaymentGatewayHttpClient.name);

  constructor(private readonly config: AppConfig['paymentGateway']) {}

  get(
    path: string,
    auth: GatewayAuth,
  ): Promise<Result<GatewayResponse, GatewayNetworkFailure>> {
    return this.request('GET', path, auth);
  }

  post(
    path: string,
    auth: GatewayAuth,
    body: unknown,
  ): Promise<Result<GatewayResponse, GatewayNetworkFailure>> {
    return this.request('POST', path, auth, body);
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    auth: GatewayAuth,
    body?: unknown,
  ): Promise<Result<GatewayResponse, GatewayNetworkFailure>> {
    try {
      const response = await fetch(`${this.config.baseUrl}${path}`, {
        method,
        headers: {
          ...this.authHeaders(auth),
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(PAYMENT_GATEWAY_TIMEOUT_MS),
      });
      this.logger.log(`${method} ${path} -> ${response.status}`);
      return ok({
        status: response.status,
        body: (await response.json()) as unknown,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'UnknownError';
      this.logger.warn(`${method} ${path} failed: ${reason}`);
      return err({ code: 'NETWORK_FAILURE' });
    }
  }

  private authHeaders(auth: GatewayAuth): Record<string, string> {
    switch (auth) {
      case 'public-key-header':
        return { 'x-merchant-public-key': this.config.publicKey };
      case 'public-bearer':
        return { authorization: `Bearer ${this.config.publicKey}` };
      case 'private-bearer':
        return { authorization: `Bearer ${this.config.privateKey}` };
    }
  }
}
