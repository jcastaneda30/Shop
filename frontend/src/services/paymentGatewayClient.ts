import type { CardFields } from '@/lib/cardValidation';
import { onlyDigits } from '@/lib/cardValidation';
import { isRecord, isString } from './apiGuards';
import type { FetchImpl } from './apiClient';
import type { ApiResult } from './apiTypes';

export type CardToken = { token: string; brand: string; lastFour: string };

export type PaymentGatewayClient = {
  tokenizeCard(card: CardFields, publicKey: string, tokenizationKey: string): Promise<ApiResult<CardToken>>;
};

// Encrypts the plaintext as a JWE for the given PEM (SPKI) public key. Injected so tests need no crypto.
export type EncryptPayload = (plaintext: string, publicKeyPem: string) => Promise<string>;

function failure<T>(code: 'TOKENIZATION_FAILED' | 'INVALID_RESPONSE', status: number): ApiResult<T> {
  // Fixed messages: nothing from the request or the response is echoed, so card data cannot leak.
  const message =
    code === 'TOKENIZATION_FAILED' ? 'The payment gateway could not tokenize the card.' : 'The payment gateway answered an unexpected response.';
  return { ok: false, error: { code, message, status } };
}

function isTokenResponse(value: unknown): value is { data: { id: string; brand: string; last_four: string } } {
  return (
    isRecord(value) &&
    isRecord(value.data) &&
    isString(value.data.id) &&
    isString(value.data.brand) &&
    isString(value.data.last_four)
  );
}

export function createPaymentGatewayClient(
  baseUrl: string,
  fetchImpl: FetchImpl,
  encrypt: EncryptPayload,
): PaymentGatewayClient {
  const root = baseUrl.replace(/\/+$/, '');

  async function request(path: string, publicKey: string, body: unknown): Promise<Response | null> {
    try {
      return await fetchImpl(`${root}${path}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${publicKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch {
      return null;
    }
  }

  async function readJson(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      return undefined;
    }
  }

  return {
    // The RSA key comes from our backend (GET /checkout/config): the browser cannot read it from the gateway.
    async tokenizeCard(card, publicKey, tokenizationKey) {
      const [expMonth = '', expYear = ''] = card.expiry.split('/');
      const plaintext = JSON.stringify({
        number: onlyDigits(card.number),
        cvc: card.cvc,
        exp_month: expMonth,
        exp_year: expYear,
        card_holder: card.holder.trim(),
      });
      let payload: string;
      try {
        payload = await encrypt(plaintext, tokenizationKey);
      } catch {
        return failure('TOKENIZATION_FAILED', 0);
      }

      const cardResponse = await request('/tokens/cards', publicKey, { payload });
      if (!cardResponse?.ok) return failure('TOKENIZATION_FAILED', cardResponse?.status ?? 0);
      const cardBody = await readJson(cardResponse);
      if (!isTokenResponse(cardBody)) return failure('INVALID_RESPONSE', cardResponse.status);
      const { id, brand, last_four } = cardBody.data;
      return { ok: true, status: cardResponse.status, data: { token: id, brand, lastFour: last_four } };
    },
  };
}
