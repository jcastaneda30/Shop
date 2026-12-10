# Frontend 07a — FE-06 Pay transaction

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The pay button sends one `POST /transactions` with the card token, the acceptance tokens and the idempotency key, and stores the transaction it gets back. A double click never sends a second payment. Polling the status comes in [07b](07b-poll-transaction.md).

**Use case:** FE-06.

**Requirements covered:**
- "When the user clicks the payment button: create a transaction in PENDING ... call the payment gateway ..." (the backend does both in one request).
- "Duplicated payments."

**Branch:** `feat/fe-06-pay-transaction` · **Depends on:** [06](06-summary-backdrop.md).

## Contract

[`POST /transactions`](../api-contract.md#post-transactions-uc-07).

## Files

- Modify: `checkoutThunks.ts` (add `payTransaction`) and its tests
- Modify: `checkoutSlice.ts` (`payment: { status, error }`) and its tests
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
     - set `step: 'paying'`, or `step: 'result'` when the status is already final.
  6. On error:

     | Error | What the user sees |
     |---|---|
     | `INSUFFICIENT_STOCK` | The same handling as in [06](06-summary-backdrop.md) |
     | `NETWORK_ERROR` | "Retry", which re-sends with the **same** idempotency key and the same token |
     | Anything else | The message, and "Edit details" |

- [ ] **Step 2: Progress UI**

  While `paying`:
  - the backdrop shows a spinner with "Processing your payment…" and `role="status"`;
  - the pay button is disabled with `aria-busy`;
  - the backdrop cannot be closed.

- [ ] **Step 3: Tests**

  - **Double click:** two quick clicks send one `POST /transactions`.
  - The request body contains the token and no card fields and no amounts; the header carries the idempotency key.
  - The vault is empty after a successful request.
  - A network error, then retry, sends the same idempotency key.
  - `INSUFFICIENT_STOCK` takes the path from [06](06-summary-backdrop.md).

- [ ] **Step 4: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`.

  Commit: `feat(frontend): pay transaction with idempotency key and double-click guard`

## Risk tests

- Double click on pay: one payment request.
- The request to the backend contains the token but no card fields and no amounts.

## Done when

- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
