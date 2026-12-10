import { Logger } from '@nestjs/common';
import { PaymentGatewayAdapter } from './payment-gateway-adapter';
import { PaymentGatewayHttpClient } from './payment-gateway-http-client';

const config = {
  baseUrl: 'https://api-sandbox.test/v1',
  publicKey: 'pub_test_KEY',
  privateKey: 'prv_test_SECRET',
  integritySecret: 'integrity_SECRET',
  eventsSecret: 'events_SECRET',
};

const merchantBody = {
  data: {
    presigned_acceptance: {
      acceptance_token: 'tok-1',
      permalink: 'https://x/terms.pdf',
      type: 'END_USER_POLICY',
    },
    presigned_personal_data_auth: {
      acceptance_token: 'tok-2',
      permalink: 'https://x/data.pdf',
      type: 'PERSONAL_DATA_AUTH',
    },
  },
};

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

describe('PaymentGatewayAdapter', () => {
  let fetchMock: jest.SpyInstance;
  let now: Date;
  let adapter: PaymentGatewayAdapter;
  const logged: unknown[] = [];

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
    now = new Date('2026-12-10T10:00:00Z');
    adapter = new PaymentGatewayAdapter(
      new PaymentGatewayHttpClient(config),
      { now: () => now },
      config.integritySecret,
    );
    logged.length = 0;
    for (const level of ['log', 'warn', 'error'] as const) {
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((...args: unknown[]) => {
          logged.push(...args);
        });
    }
  });

  afterEach(() => jest.restoreAllMocks());

  describe('getAcceptanceTokens', () => {
    it('reads both tokens with the public key header', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, merchantBody));

      expect(await adapter.getAcceptanceTokens()).toEqual({
        ok: true,
        value: {
          endUserPolicy: {
            acceptanceToken: 'tok-1',
            permalink: 'https://x/terms.pdf',
          },
          personalDataAuth: {
            acceptanceToken: 'tok-2',
            permalink: 'https://x/data.pdf',
          },
        },
      });
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api-sandbox.test/v1/merchants/info');
      expect(init.headers).toMatchObject({
        'x-merchant-public-key': 'pub_test_KEY',
      });
    });

    it.each([
      [
        'a server error',
        () => fetchMock.mockResolvedValue(jsonResponse(500, {})),
      ],
      [
        'a timeout',
        () =>
          fetchMock.mockRejectedValue(
            new DOMException('timeout', 'TimeoutError'),
          ),
      ],
      [
        'an unexpected body',
        () => fetchMock.mockResolvedValue(jsonResponse(200, { data: {} })),
      ],
      [
        'a body that is not JSON',
        () =>
          fetchMock.mockResolvedValue(new Response('<html>', { status: 200 })),
      ],
    ])('returns PAYMENT_GATEWAY_UNAVAILABLE on %s', async (_case, arrange) => {
      arrange();

      expect(await adapter.getAcceptanceTokens()).toEqual({
        ok: false,
        error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
      });
    });

    it('keeps the tokens for 5 minutes', async () => {
      fetchMock.mockImplementation(() =>
        Promise.resolve(jsonResponse(200, merchantBody)),
      );

      await adapter.getAcceptanceTokens();
      now = new Date('2026-12-10T10:04:59Z');
      await adapter.getAcceptanceTokens();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      now = new Date('2026-12-10T10:05:00Z');
      await adapter.getAcceptanceTokens();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('getTokenizationKey', () => {
    const body = (publicKey: unknown) => ({ data: { publicKey } });
    const oneLine =
      '-----BEGIN PUBLIC KEY----- MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A MIIBCgKCAQEAu1SU1LfV -----END PUBLIC KEY-----';
    const normalized =
      '-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\nMIIBCgKCAQEAu1SU1LfV\n-----END PUBLIC KEY-----';

    it('reads the key with the public key as bearer and normalizes the one-line PEM', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, body(oneLine)));

      expect(await adapter.getTokenizationKey()).toEqual({
        ok: true,
        value: normalized,
      });
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api-sandbox.test/v1/tokens/keys/tokenization');
      expect(init.headers).toMatchObject({
        authorization: 'Bearer pub_test_KEY',
      });
    });

    it('keeps a PEM that already has line breaks', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, body(normalized)));

      expect(await adapter.getTokenizationKey()).toEqual({
        ok: true,
        value: normalized,
      });
    });

    it.each([
      [
        'a server error',
        () => fetchMock.mockResolvedValue(jsonResponse(500, {})),
      ],
      [
        'a timeout',
        () =>
          fetchMock.mockRejectedValue(
            new DOMException('timeout', 'TimeoutError'),
          ),
      ],
      [
        'a missing key',
        () => fetchMock.mockResolvedValue(jsonResponse(200, { data: {} })),
      ],
      [
        'a key that is not a PEM public key',
        () => fetchMock.mockResolvedValue(jsonResponse(200, body('abc'))),
      ],
    ])('returns PAYMENT_GATEWAY_UNAVAILABLE on %s', async (_case, arrange) => {
      arrange();

      expect(await adapter.getTokenizationKey()).toEqual({
        ok: false,
        error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
      });
    });

    it('keeps the key for 5 minutes', async () => {
      fetchMock.mockImplementation(() =>
        Promise.resolve(jsonResponse(200, body(oneLine))),
      );

      await adapter.getTokenizationKey();
      now = new Date('2026-12-10T10:04:59Z');
      await adapter.getTokenizationKey();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      now = new Date('2026-12-10T10:05:00Z');
      await adapter.getTokenizationKey();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  it('never logs keys or secrets', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: 'boom' }));
    fetchMock.mockRejectedValueOnce(new Error('network down'));

    await adapter.getAcceptanceTokens();
    await adapter.getAcceptanceTokens();

    expect(logged.length).toBeGreaterThan(0);
    expect(JSON.stringify(logged)).not.toMatch(/KEY|SECRET/);
  });

  describe('createPayment', () => {
    const payment = {
      reference: 'TX-20261210-AAAAAAAAAAAA',
      amountInCents: 51300000,
      currency: 'COP' as const,
      customerEmail: 'jane@example.com',
      cardToken: 'tok_test_CARD',
      installments: 1,
      acceptanceToken: 'acc-1',
      personalDataAuthToken: 'acc-2',
    };

    it('sends the signed payment with the private key and returns the gateway ID', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(201, { data: { id: 'ext-1', status: 'PENDING' } }),
      );

      expect(await adapter.createPayment(payment)).toEqual({
        ok: true,
        value: { externalPaymentId: 'ext-1', status: 'PENDING' },
      });
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api-sandbox.test/v1/transactions');
      expect(init.method).toBe('POST');
      expect(init.headers).toMatchObject({
        authorization: 'Bearer prv_test_SECRET',
      });
      expect(JSON.parse(init.body as string)).toEqual({
        acceptance_token: 'acc-1',
        accept_personal_auth: 'acc-2',
        amount_in_cents: 51300000,
        currency: 'COP',
        customer_email: 'jane@example.com',
        reference: 'TX-20261210-AAAAAAAAAAAA',
        signature: expect.stringMatching(/^[0-9a-f]{64}$/) as string,
        payment_method: {
          type: 'CARD',
          token: 'tok_test_CARD',
          installments: 1,
        },
      });
    });

    it('returns PAYMENT_REJECTED with the reason on a 4xx', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(422, {
          error: {
            type: 'INPUT_VALIDATION_ERROR',
            reason: 'The token was already used',
          },
        }),
      );

      expect(await adapter.createPayment(payment)).toEqual({
        ok: false,
        error: {
          code: 'PAYMENT_REJECTED',
          reason: 'The token was already used',
        },
      });
    });

    it.each([
      ['a 5xx', () => fetchMock.mockResolvedValue(jsonResponse(503, {}))],
      [
        'a timeout',
        () =>
          fetchMock.mockRejectedValue(
            new DOMException('timeout', 'TimeoutError'),
          ),
      ],
      [
        'an answer without an ID',
        () => fetchMock.mockResolvedValue(jsonResponse(201, { data: {} })),
      ],
    ])('returns PAYMENT_GATEWAY_UNAVAILABLE on %s', async (_case, arrange) => {
      arrange();

      expect(await adapter.createPayment(payment)).toEqual({
        ok: false,
        error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
      });
    });

    it('never logs the card token or the signature', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(422, { error: { reason: 'bad' } }),
      );

      await adapter.createPayment(payment);

      expect(JSON.stringify(logged)).not.toMatch(/CARD|SECRET|[0-9a-f]{64}/);
    });
  });

  describe('getPaymentStatus', () => {
    it.each(['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'])(
      'reads %s with the private key',
      async (status) => {
        fetchMock.mockResolvedValue(
          jsonResponse(200, {
            data: {
              id: 'ext-1',
              reference: 'TX-1',
              status,
              status_message: 'msg',
            },
          }),
        );

        expect(await adapter.getPaymentStatus('ext-1')).toEqual({
          ok: true,
          value: { status, statusMessage: 'msg', reference: 'TX-1' },
        });
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe('https://api-sandbox.test/v1/transactions/ext-1');
        expect(init.headers).toMatchObject({
          authorization: 'Bearer prv_test_SECRET',
        });
      },
    );

    it.each([
      ['a 404', () => fetchMock.mockResolvedValue(jsonResponse(404, {}))],
      ['a 5xx', () => fetchMock.mockResolvedValue(jsonResponse(500, {}))],
      [
        'a timeout',
        () =>
          fetchMock.mockRejectedValue(
            new DOMException('timeout', 'TimeoutError'),
          ),
      ],
      [
        'an unknown status',
        () =>
          fetchMock.mockResolvedValue(
            jsonResponse(200, { data: { status: 'WHATEVER' } }),
          ),
      ],
    ])('returns PAYMENT_GATEWAY_UNAVAILABLE on %s', async (_case, arrange) => {
      arrange();

      expect(await adapter.getPaymentStatus('ext-1')).toEqual({
        ok: false,
        error: { code: 'PAYMENT_GATEWAY_UNAVAILABLE' },
      });
    });
  });
});
