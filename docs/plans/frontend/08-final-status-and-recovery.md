# Frontend 08 — FE-07 Final status and recovery after refresh

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Show the result of the transaction.
- Then go back to the product page with the stock refreshed.
- After a refresh at any step, resume where the user was, and never start a second payment.

**Use case:** FE-07.

**Requirements covered:**
- "Finally, show the result of the transaction and redirect to the product page with the stock updated."
- "Must be resilient: recover the client's progress after a page refresh."
- Flow steps "4. Final status" and "5. Product page".

**Branch:** `feat/fe-07-final-status-and-recovery` · **Depends on:** [07](07-pay-and-poll.md).

## Contract

[`GET /transactions/:id`](../api-contract.md#get-transactionsid-uc-08) and [`GET /products/:id`](../api-contract.md#get-productsid-uc-02).

## Files

- Create: `src/features/checkout/TransactionResult.tsx`, `TransactionResult.test.tsx`
- Create: `src/features/checkout/useCheckoutRecovery.ts`, `useCheckoutRecovery.test.tsx`
- Modify: `checkoutSlice.ts` (`finishCheckout`), `ProductPage.tsx`, `src/app/AppProviders.tsx`

## Steps

- [ ] **Step 1: Result screen**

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

- [ ] **Step 2: Back to the product page**

  "Back to product" dispatches `finishCheckout()` and refetches the product, so the stock is updated. `finishCheckout()` clears:
  - the transaction;
  - the idempotency key;
  - the step;
  - the quote.

  It keeps `customerId`, the customer data and the shipping data for the next purchase.

  After an `APPROVED` result, the page also redirects there automatically after 8 seconds. A visible countdown can be cancelled by any interaction.

  Test: the stock shown after going back comes from a new `GET /products/:id`.

- [ ] **Step 3: Recovery on load**

  `useCheckoutRecovery()` runs once on app start, after the persisted state has loaded:

  | Persisted state | Action |
  |---|---|
  | `transaction` not final | Navigate to `/products/:productId`, set `step: 'paying'`, start `pollTransaction`. **Never** call `POST /transactions` |
  | `transaction` final | `step: 'result'` |
  | `step` is `summary` or `paying` without a transaction, and the vault is empty | `step: 'form'` with the "enter your card again" message, as in [05](05-card-tokenization.md) |
  | `step` is `form` | Reopen the modal with the customer and shipping data |
  | Anything else | Nothing |

- [ ] **Step 4: Tests**

  Recreate the store from a `localStorage` snapshot to simulate a refresh:
  - A `PENDING` transaction resumes polling, and no `POST /transactions` is sent (assert the API mock).
  - An `APPROVED` transaction shows the result.
  - `summary` without a token goes back to `form`.
  - `form` reopens the modal with the data.
  - After "Back to product", `localStorage` has no transaction and no idempotency key, but keeps the customer data.

- [ ] **Step 5: Full flow test**

  One integration test runs list → product → modal → summary → pay → poll → result → product with the API and gateway clients mocked. It asserts each step and the final stock refresh.

- [ ] **Step 6: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`. Refresh the browser manually at each step against the fixtures server.

  Commits:
  - `feat(frontend): show transaction result and return to product page`
  - `feat(frontend): recover checkout progress after refresh`
  - `test(frontend): add full checkout flow test`

## Risk tests

- A refresh while a payment is `PENDING`: polling resumes and no second payment request is sent.
- A refresh on the summary never reuses a token, because none survives.
- A completed checkout leaves no transaction data behind.

## Done when

- [ ] Each step was refreshed by hand in the browser and resumed correctly.
- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
