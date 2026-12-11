# Frontend 08a — FE-07 Transaction result and return to the product page

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Show the result of the transaction.
- Then go back to the product page with the stock refreshed.

Recovery after a refresh comes in [08b](08b-checkout-recovery.md).

**Use case:** FE-07.

**Requirements covered:**
- "Finally, show the result of the transaction and redirect to the product page with the stock updated."
- Flow steps "4. Final status" and "5. Product page".

**Branch:** `feat/fe-07-transaction-result` · **Depends on:** [07b](07b-poll-transaction.md).

## Contract

[`GET /transactions/:id`](../api-contract.md#get-transactionsid-uc-08) and [`GET /products/:id`](../api-contract.md#get-productsid-uc-02).

## Files

- Create: `src/features/checkout/TransactionResult.tsx`, `TransactionResult.test.tsx`
- Modify: `checkoutSlice.ts` (`finishCheckout`, the full final transaction for the result screen), `ProductPage.tsx`

## Steps

- [x] **Step 1: Result screen**

  Shown when `step === 'result'`. One state per status:

  | Status | Shown |
  |---|---|
  | `APPROVED` | Success icon, "Payment approved", the reference, the total, "Your order will be delivered to <city>" |
  | `DECLINED` | "Payment declined" and the gateway's `statusMessage` when there is one |
  | `ERROR` or `VOIDED` | "We could not process your payment" |

  - Icons are `aria-hidden`, and the heading has the status.
  - Buttons:
    - "Back to product" for every status;
    - "Try again" for failures, which starts a new checkout at `form` with a new idempotency key and the customer and shipping data kept.

- [x] **Step 2: Back to the product page**

  "Back to product" dispatches `finishCheckout()` and refetches the product, so the stock is updated. `finishCheckout()` clears:
  - the transaction;
  - the idempotency key;
  - the step;
  - the quote.

  It keeps `customerId`, the customer data and the shipping data for the next purchase.

  After an `APPROVED` result, the page also redirects there automatically after 8 seconds. A visible countdown can be cancelled by any interaction.

- [x] **Step 3: Tests**

  - Each status shows its text.
  - The stock shown after going back comes from a new `GET /products/:id`.
  - After "Back to product", the state has no transaction and no idempotency key, but keeps the customer data.
  - "Try again" opens the form with the customer data and without a transaction.
  - The countdown goes back by itself after 8 seconds, and an interaction cancels it.

- [x] **Step 4: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`. Check the result screen at 375 × 667 and 1280 px against the fixtures server.

  Commit: `feat(frontend): show transaction result and return to product page`

## Risk tests

- A completed checkout leaves no transaction data behind.

## Done when

- [x] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [x] The gateway's name does not appear in the repo.
