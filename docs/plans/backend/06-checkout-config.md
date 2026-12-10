# Backend 06 — UC-04 Checkout config and the payment gateway port

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `GET /checkout/config` returns the public key, the fees and the two acceptance tokens with their links. This task introduces the `PaymentGateway` port and its HTTP adapter. [08](08-create-and-pay-transaction.md), [09](09-get-and-sync-transaction.md) and [11](11-payment-events-consumer.md) extend them.

**Use cases:** UC-04 `GetCheckoutConfigUseCase`.

**Requirements covered:**
- "Always use the Sandbox environment."
- "Use the UAT sandbox API URL and sandbox keys provided for the test, loaded from environment variables."
- The frontend needs the public key to tokenize the card, and the acceptance tokens to show the terms.

**Branch:** `feat/uc-04-checkout-config` · **Depends on:** [02](02-shared-kernel.md).

## Contract

[`GET /checkout/config`](../api-contract.md#get-checkoutconfig-uc-04).

## Gateway facts used here

Read from the gateway's docs. Check them in the sandbox before relying on them.

- `GET {PAYMENT_GATEWAY_BASE_URL}/merchants/info` with the header `x-merchant-public-key: <public key>`.
  - The older `GET /merchants/<public key>` was announced as removed on 2026-10-31. Do not use it.
- The response has two tokens:
  - `data.presigned_acceptance` (`acceptance_token`, `permalink`, type `END_USER_POLICY`);
  - `data.presigned_personal_data_auth` (`acceptance_token`, `permalink`, type `PERSONAL_DATA_AUTH`).
- The user must explicitly accept both before paying.

## Files

- Create: `src/checkout/domain/ports/payment-gateway.ts` (interface and `PAYMENT_GATEWAY` token). It lives in `checkout` because both checkout and transactions use it.
- Create: `src/checkout/domain/errors/payment-gateway-errors.ts` (`PaymentGatewayUnavailable = { code: 'PAYMENT_GATEWAY_UNAVAILABLE' }`)
- Create: `src/checkout/application/use-cases/get-checkout-config-use-case.ts` and its spec
- Create: `src/checkout/infrastructure/payment-gateway/payment-gateway-adapter.ts`, `payment-gateway-http-client.ts`, `payment-gateway-mapper.ts`, and their specs
- Create: `src/checkout/infrastructure/http/checkout.controller.ts`, `dto/checkout-config-response.dto.ts`, the controller spec
- Create: `src/checkout/infrastructure/checkout.module.ts` (exports `PAYMENT_GATEWAY`)
- Create: `test/support/fake-payment-gateway.ts`, used by every later spec and by e2e tests in place of the adapter
- Modify: `error-status-map.ts` (`PAYMENT_GATEWAY_UNAVAILABLE` → 502)

## Steps

- [x] **Step 1: Port**

  ```ts
  export type AcceptanceTokens = {
    endUserPolicy: { acceptanceToken: string; permalink: string };
    personalDataAuth: { acceptanceToken: string; permalink: string };
  };
  export interface PaymentGateway {
    getAcceptanceTokens(): Promise<Result<AcceptanceTokens, PaymentGatewayUnavailable>>;
    // createPayment is added in 08, getPaymentStatus in 09
  }
  ```

- [x] **Step 2: Failing use case test**

  With `FakePaymentGateway`:
  - Success returns `publicKey`, `currency: 'COP'`, the fees from `FeePolicy` and both tokens.
  - A gateway failure returns `PAYMENT_GATEWAY_UNAVAILABLE`.

  The public key comes into the use case through its constructor, not from `process.env`.

- [x] **Step 3: Implement the use case**

- [x] **Step 4: HTTP client and adapter**

  `PaymentGatewayHttpClient` wraps `fetch`:
  - base URL from config;
  - a 10 s timeout with `AbortSignal.timeout`;
  - JSON parsing;
  - one method per auth mode: public-key header, `Authorization: Bearer <public key>`, `Authorization: Bearer <private key>`.
  - It returns `Result` and never throws on HTTP errors.
  - It never logs request bodies, response bodies or keys. It logs only the method, the path and the status.

  `PaymentGatewayAdapter.getAcceptanceTokens`:
  - maps the gateway's snake_case JSON to `AcceptanceTokens` with a type guard;
  - turns non-2xx responses, timeouts and bad JSON into `PAYMENT_GATEWAY_UNAVAILABLE`.

  Specs mock `fetch` (`jest.spyOn(global, 'fetch')`) for: 200, 500, timeout and an invalid body.

  The adapter asks the gateway for new acceptance tokens on every call and never caches them: the gateway accepts each acceptance token for one payment only and rejects a reused one with `422 INPUT_VALIDATION_ERROR`. Only the tokenization key is cached (5 minutes, specced with a fake `Clock`).

- [x] **Step 5: Controller and module**

  `@Get('checkout/config')`. The controller spec covers 200 and 502.

- [x] **Step 6: E2E**

  Override the `PAYMENT_GATEWAY` provider with `FakePaymentGateway`, and check the response shape. E2E tests never call the real gateway.

- [ ] **Step 7: Manual sandbox check** (pending: needs the real sandbox keys in `.env`)

  With real sandbox keys in `.env`, run `npm run start:dev` and `curl localhost:3000/checkout/config`. Expected: two tokens with PDF links.

  Write in the task's PR description what the sandbox actually returned. Do not paste keys.

- [x] **Step 8: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commits:
  - `feat(backend): add payment gateway port and http adapter`
  - `feat(backend): add checkout config use case and endpoint`

## Risk tests

- The gateway is down: 502 with the contract body; the app does not crash.
- No key or token is ever written to the logs. Spy on the `Logger` in the adapter spec.

## Done when

- [x] The private key, integrity secret and events secret never appear in any response.
- [x] The adapter is the only file that knows the gateway's URLs and JSON shapes.
- [x] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [x] The gateway's name does not appear in the repo.
