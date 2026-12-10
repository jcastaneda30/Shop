# Frontend 08b — FE-07 Checkout recovery after refresh

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After a refresh at any step, resume where the user was, and never start a second payment. Close the track with one test of the whole flow.

**Use case:** FE-07.

**Requirements covered:**
- "Must be resilient: recover the client's progress after a page refresh."

**Branch:** `feat/fe-07-checkout-recovery` · **Depends on:** [08a](08a-transaction-result.md).

## Contract

[`GET /transactions/:id`](../api-contract.md#get-transactionsid-uc-08).

## Files

- Create: `src/features/checkout/useCheckoutRecovery.ts`, `useCheckoutRecovery.test.tsx`
- Create: `src/app/checkoutFlow.test.tsx` (full flow)
- Modify: `src/app/AppProviders.tsx`

## Steps

- [x] **Step 1: Recovery on load**

  `useCheckoutRecovery()` runs once on app start, after the persisted state has loaded:

  | Persisted state | Action |
  |---|---|
  | `transaction` not final | Navigate to `/products/:productId`, set `step: 'paying'`, start `pollTransaction`. **Never** call `POST /transactions` |
  | `transaction` final | Navigate to `/products/:productId`, `step: 'result'` |
  | `step` is `summary` or `paying` without a transaction, and the vault is empty | `step: 'form'` with the "enter your card again" message, as in [05](05-card-tokenization.md) |
  | `step` is `form` | Navigate to `/products/:productId` and reopen the modal with the customer and shipping data |
  | Anything else | Nothing |

- [x] **Step 2: Tests**

  Recreate the store from a `localStorage` snapshot to simulate a refresh:
  - A `PENDING` transaction resumes polling, and no `POST /transactions` is sent (assert the API mock).
  - An `APPROVED` transaction shows the result.
  - `summary` without a token goes back to `form`.
  - `form` reopens the modal with the data.

- [ ] **Step 3: Full flow test**

  One integration test runs list → product → modal → summary → pay → poll → result → product with the API and gateway clients mocked. It asserts each step and the final stock refresh.

- [ ] **Step 4: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`. Refresh the browser manually at each step against the fixtures server.

  Commits:
  - `feat(frontend): recover checkout progress after refresh`
  - `test(frontend): add full checkout flow test`

## Risk tests

- A refresh while a payment is `PENDING`: polling resumes and no second payment request is sent.
- A refresh on the summary never reuses a token, because none survives.

## Done when

- [ ] Each step was refreshed by hand in the browser and resumed correctly.
- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
