# Frontend 07 — FE-06 Pay and poll

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The pay button sends one `POST /transactions` with the card token, the acceptance tokens and the idempotency key, then polls `GET /transactions/:id` until the status is final. A double click never sends a second payment.

**Use case:** FE-06.

**Requirements covered:**
- "When the user clicks the payment button: create a transaction in PENDING ... call the payment gateway ..." (the backend does both in one request).
- "Duplicated payments."
- "Check the final transaction status."

**Branch:** `feat/fe-06-pay-and-poll` · **Depends on:** [06](06-summary-backdrop.md).

## Contract

[`POST /transactions`](../api-contract.md#post-transactions-uc-07) and [`GET /transactions/:id`](../api-contract.md#get-transactionsid-uc-08).

## Files

- Create: `src/features/checkout/checkoutConstants.ts` (`POLL_INTERVAL_MS = 3000`, `POLL_MAX_ATTEMPTS = 20`)
- Modify: `checkoutThunks.ts` (add `payTransaction` and `pollTransaction`) and its tests
- Modify: `checkoutSlice.ts` (`payment: { status, error }`, `polling: { attempts, exhausted }`) and its tests
- Modify: `SummaryBackdrop.tsx` (pay button states)
- Create: `src/features/checkout/PaymentProgress.tsx` and its test

## Steps

- [ ] **Step 1: Pay thunk**

  `payTransaction()`:
  1. **Guard:** if `payment.status === 'loading'`, or `checkout.transaction` exists and is not final, do nothing. Use the thunk's `condition` option.
  2. Read the token from the vault. If it is missing, go back to `form` with the "enter your card again" message.
  3. Build the body from the state: `productId`, `quantity`, `customerId`, `shippingAddress`, and `payment` with `cardToken`, `installments: 1`, `acceptanceToken` and `personalDataAuthToken`. **No amounts.**
  4. Send it with `idempotencyKey`.
  5. On `201` or `200`:
     - store `transaction: { id, status }` (persisted);
     - clear the vault, because the token has been used;
     - set `step: 'paying'`;
     - start polling, unless the status is already final.
  6. On error:

     | Error | What the user sees |
     |---|---|
     | `INSUFFICIENT_STOCK` | The same handling as in [06](06-summary-backdrop.md) |
     | `NETWORK_ERROR` | "Retry", which re-sends with the **same** idempotency key and the same token |
     | Anything else | The message, and "Edit details" |

- [ ] **Step 2: Poll thunk**

  `pollTransaction(transactionId)` calls `GET /transactions/:id` every `POLL_INTERVAL_MS`:
  - It stops on a final status (sets `step: 'result'`) or after `POLL_MAX_ATTEMPTS`.
  - It reaching the limit sets `polling.exhausted: true` and does **not** mark the transaction as failed.
  - A network error counts as an attempt and keeps polling.
  - It is cancellable (an abort signal), so leaving the page stops it.

  Tests with fake timers:
  - final on the 3rd call;
  - exhausted after 20;
  - a network error in between;
  - cancel.

- [ ] **Step 3: Progress UI**

  While `paying`:
  - the backdrop shows a spinner with "Processing your payment…" and `role="status"`;
  - the pay button is disabled with `aria-busy`;
  - the backdrop cannot be closed.

  When exhausted, it shows "Your payment is still being processed" and a "Check again" button that restarts the polling with a fresh attempt count.

- [ ] **Step 4: Tests**

  - **Double click:** two quick clicks send one `POST /transactions`.
  - The request body contains the token and no card fields and no amounts; the header carries the idempotency key.
  - The vault is empty after a successful request.
  - A network error, then retry, sends the same idempotency key.
  - Exhausted polling shows "Check again" and the transaction stays `PENDING` in the state.

- [ ] **Step 5: Manual check**

  Against the fixtures server, which approves after 3 polls, and if possible against a local backend with the sandbox:
  - `4242 4242 4242 4242` ends in `APPROVED`;
  - `4111 1111 1111 1111` ends in `DECLINED`.

- [ ] **Step 6: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`.

  Commits:
  - `feat(frontend): pay transaction with idempotency key and double-click guard`
  - `feat(frontend): poll transaction status with attempt limit`

## Risk tests

- Double click on pay: one payment request.
- The request to the backend contains the token but no card fields and no amounts.
- The polling limit shows "processing" with "Check again", and the transaction is not marked as failed.

## Done when

- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
