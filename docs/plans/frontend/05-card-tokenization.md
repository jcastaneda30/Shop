# Frontend 05 — FE-04 Card tokenization

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On modal submit, the browser:
1. encrypts the card data;
2. exchanges it with the payment gateway for a single-use token, using the public key;
3. keeps the token only in memory.

Card data never reaches our backend and is never stored.

**Use case:** FE-04.

**Requirements covered:**
- "Card data is tokenized in the frontend; the raw card number never reaches the backend."
- "Safely handling sensitive data."

**Branch:** `feat/fe-04-card-tokenization` · **Depends on:** [04](04-checkout-modal.md).

## Contract

[`GET /checkout/config`](../api-contract.md#get-checkoutconfig-uc-04) gives the public key. The gateway calls are not part of our contract; see below.

## Gateway facts used here

Read from the gateway's docs. Check them in the sandbox.

1. `GET {VITE_PAYMENT_GATEWAY_URL}/tokens/keys/tokenization` with `Authorization: Bearer <public key>`. The response has `data.publicKey`, an RSA public key in PEM.
2. Build a JWE with `alg: 'RSA-OAEP-256'` and `enc: 'A256GCM'`. The plaintext is `{ number, cvc, exp_month, exp_year, card_holder }`, with the month and year as 2-digit strings.
3. `POST {VITE_PAYMENT_GATEWAY_URL}/tokens/cards` with `Authorization: Bearer <public key>` and body `{ "payload": "<JWE>" }`. The response has `data.id` (the token), `data.brand` and `data.last_four`.

If the sandbox does not accept the encrypted payload, the docs allow plain fields in step 3 (`{ number, cvc, exp_month, exp_year, card_holder }`). Use that only if encryption fails in the sandbox, and write down why in this file.

## Files

- Modify: `package.json` (`jose`, already allowed by the stack in `frontend/AGENTS.md`)
- Create: `src/services/paymentGatewayClient.ts`, `paymentGatewayClient.test.ts`
- Create: `src/features/checkout/cardTokenVault.ts`, `cardTokenVault.test.ts`
- Modify: `src/features/checkout/checkoutThunks.ts` (add `fetchCheckoutConfig` and `tokenizeCard`) and its tests
- Modify: `checkoutSlice.ts` (add `config` state, not persisted; `tokenization` status)
- Modify: `CheckoutModal.tsx` (replace the stub from [04](04-checkout-modal.md))
- Modify: `frontend/docs/card-data-security.md` (align with this flow)
- Modify: `.env.example` (`VITE_PAYMENT_GATEWAY_URL` with the sandbox URL)

## Steps

- [x] **Step 1: Token vault**

  A module-scope holder with `set(token, last4, brand)`, `get()` and `clear()`. It is not Redux, not storage and not React state.

  Tests:
  - `get` after `set` returns the token;
  - after `clear` it returns null;
  - a new module instance (refresh) starts empty.

- [x] **Step 2: Gateway client**

  `createPaymentGatewayClient(baseUrl, fetchImpl, encrypt)` has one method:

  ```ts
  tokenizeCard(card: CardFields, publicKey: string): Promise<ApiResult<{ token: string; brand: string; lastFour: string }>>
  ```

  It runs the three calls above. `encrypt` is injected, so tests do not need real crypto; the real one uses `jose`'s `CompactEncrypt` with the imported SPKI key.
  - It validates both responses with type guards.
  - It never logs anything.
  - It never puts card data in an error message.

  Tests with a fake `fetch`:
  - the key request carries the public key;
  - the card request carries `{ payload }`, not plain fields;
  - errors become `{ code: 'TOKENIZATION_FAILED' }`;
  - an invalid response becomes `INVALID_RESPONSE`.

- [x] **Step 3: Checkout config thunk**

  `fetchCheckoutConfig` runs when the modal opens. It stores `publicKey`, the fees and the acceptance tokens in `checkout.config`, which is not persisted. Tests: success, and `PAYMENT_GATEWAY_UNAVAILABLE`.

- [x] **Step 4: Tokenize thunk**

  `tokenizeCard(cardFields)`:
  - calls the gateway client with `config.publicKey`;
  - on success, stores the token in the vault (via `extraArgument`), sets `step: 'summary'`, and stores only the brand and last 4 digits in Redux for the summary;
  - on failure, stays on `form` with "We could not verify your card. Check the data or try another card."

  The card fields go in as the thunk argument and are not kept anywhere. Make sure RTK's `meta.arg` of this thunk is not persisted, and redact it if any logger is ever added.

- [x] **Step 5: Wire the modal**

  On submit: `registerCustomer` → `tokenizeCard`. The card fields are cleared in a `finally`, whatever the result.

  Tests:
  - On success the token is in the vault, not in the store.
  - The card inputs are empty.
  - `step` is `summary`.
  - On failure the inputs are cleared and an error is shown.
  - The request sent to **our** API (`POST /customers`) contains no card field.

- [x] **Step 6: Refresh rule**

  If the app loads with a persisted `step: 'summary'` (or `paying` without a transaction) and the vault is empty, set `step: 'form'` with the customer and shipping data kept, and show "For your security, please enter your card again." Test it.

- [x] **Step 7: Security doc**

  Update `frontend/docs/card-data-security.md` with this exact flow and checklist:
  - encryption;
  - the token only in memory;
  - the fields cleared;
  - nothing logged;
  - no card field in Redux, storage or requests to our API.

- [ ] **Step 8: Manual sandbox check**

  With `VITE_PAYMENT_GATEWAY_URL` set to the sandbox and a real public key coming from a backend or the fixtures server, tokenize `4242 4242 4242 4242`. The network panel shows the two gateway calls, and no card data going to our API.

- [ ] **Step 9: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`.

  Commits:
  - `feat(frontend): add in-memory card token vault`
  - `feat(frontend): tokenize card with encrypted payload in the browser`
  - `docs(frontend): update card data security checklist`

## Risk tests

- The card form is cleared after tokenization, on success and on failure.
- No card field or token is in Redux or `localStorage`.
- No request to our API contains card fields.
- A refresh after tokenization asks for the card again.

## Done when

- [x] `frontend/docs/card-data-security.md` matches the implementation.
- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
