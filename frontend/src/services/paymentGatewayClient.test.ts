import { createPaymentGatewayClient, type EncryptPayload } from './paymentGatewayClient';
import type { CardFields } from '@/lib/cardValidation';

const card: CardFields = { number: '4242 4242 4242 4242', expiry: '12/29', cvc: '123', holder: 'Jane Doe' };
const baseUrl = 'https://sandbox.payment-gateway.example/v1/';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function setup(responses: Array<Response | Error>) {
  const queue = [...responses];
  const fetchImpl = jest.fn(async () => {
    const next = queue.shift();
    if (next instanceof Error) throw next;
    return next ?? jsonResponse({}, 500);
  });
  const encrypt = jest.fn<ReturnType<EncryptPayload>, Parameters<EncryptPayload>>(async () => 'encrypted.jwe');
  return { fetchImpl, encrypt, client: createPaymentGatewayClient(baseUrl, fetchImpl, encrypt) };
}

const keyResponse = () => jsonResponse({ data: { publicKey: '-----BEGIN PUBLIC KEY-----x' } });
const tokenResponse = () => jsonResponse({ data: { id: 'tok_1', brand: 'VISA', last_four: '4242' } }, 201);

describe('paymentGatewayClient', () => {
  it('asks for the tokenization key with the public key', async () => {
    const { client, fetchImpl } = setup([keyResponse(), tokenResponse()]);

    await client.tokenizeCard(card, 'pub_test_1');

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://sandbox.payment-gateway.example/v1/tokens/keys/tokenization');
    expect(init.method ?? 'GET').toBe('GET');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer pub_test_1' });
  });

  it('encrypts the card fields with the returned key and sends only the payload', async () => {
    const { client, fetchImpl, encrypt } = setup([keyResponse(), tokenResponse()]);

    const result = await client.tokenizeCard(card, 'pub_test_1');

    expect(encrypt).toHaveBeenCalledWith(
      JSON.stringify({ number: '4242424242424242', cvc: '123', exp_month: '12', exp_year: '29', card_holder: 'Jane Doe' }),
      '-----BEGIN PUBLIC KEY-----x',
    );
    const [url, init] = fetchImpl.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('https://sandbox.payment-gateway.example/v1/tokens/cards');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer pub_test_1' });
    expect(JSON.parse(String(init.body))).toEqual({ payload: 'encrypted.jwe' });
    expect(String(init.body)).not.toContain('4242');
    expect(result).toEqual({ ok: true, status: 201, data: { token: 'tok_1', brand: 'VISA', lastFour: '4242' } });
  });

  it.each([
    ['the key request answers an error', [jsonResponse({ error: {} }, 401)]],
    ['the card request answers an error', [keyResponse(), jsonResponse({ error: { type: 'INPUT_VALIDATION_ERROR' } }, 422)]],
    ['the network fails', [new TypeError('offline')]],
    ['the card request has a network failure', [keyResponse(), new TypeError('offline')]],
  ])('returns TOKENIZATION_FAILED when %s', async (_name, responses) => {
    const { client } = setup(responses);

    const result = await client.tokenizeCard(card, 'pub_test_1');

    expect(result).toMatchObject({ ok: false, error: { code: 'TOKENIZATION_FAILED' } });
    expect(JSON.stringify(result)).not.toMatch(/4242|123|Jane/);
  });

  it('returns TOKENIZATION_FAILED when encryption fails', async () => {
    const { client, encrypt } = setup([keyResponse()]);
    encrypt.mockRejectedValue(new Error('bad key 4242424242424242'));

    const result = await client.tokenizeCard(card, 'pub_test_1');

    expect(result).toMatchObject({ ok: false, error: { code: 'TOKENIZATION_FAILED' } });
    expect(JSON.stringify(result)).not.toContain('4242');
  });

  it.each([
    ['the key response', [jsonResponse({ data: {} })]],
    ['the token response', [keyResponse(), jsonResponse({ data: { id: 'tok_1' } })]],
    ['a non-JSON key response', [new Response('nope', { status: 200 })]],
  ])('returns INVALID_RESPONSE for %s', async (_name, responses) => {
    const { client } = setup(responses);

    const result = await client.tokenizeCard(card, 'pub_test_1');

    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_RESPONSE' } });
  });
});
