# Frontend 07b — FE-06 Poll transaction status

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After the payment is sent, poll `GET /transactions/:id` until the status is final, with an attempt limit. Reaching the limit never marks the transaction as failed.

**Use case:** FE-06.

**Requirements covered:**
- "Check the final transaction status."

**Branch:** `feat/fe-06-poll-transaction` · **Depends on:** [07a](07a-pay-transaction.md).

## Contract

[`GET /transactions/:id`](../api-contract.md#get-transactionsid-uc-08).

## Files

- Create: `src/features/checkout/checkoutConstants.ts` (`POLL_INTERVAL_MS = 3000`, `POLL_MAX_ATTEMPTS = 20`)
- Modify: `checkoutThunks.ts` (add `pollTransaction`; `payTransaction` starts it) and its tests
- Modify: `checkoutSlice.ts` (`polling: { attempts, exhausted }`) and its tests
- Modify: `PaymentProgress.tsx` (exhausted state) and its test

## Steps

- [x] **Step 1: Poll thunk**

  `pollTransaction(transactionId)` calls `GET /transactions/:id` every `POLL_INTERVAL_MS`:
  - It stops on a final status (sets `step: 'result'`) or after `POLL_MAX_ATTEMPTS`.
  - It reaching the limit sets `polling.exhausted: true` and does **not** mark the transaction as failed.
  - A network error counts as an attempt and keeps polling.
  - It is cancellable (an abort signal), so leaving the page stops it.

  `payTransaction` from [07a](07a-pay-transaction.md) starts it when the returned status is not final.

  Tests with fake timers:
  - final on the 3rd call;
  - exhausted after 20;
  - a network error in between;
  - cancel.

- [x] **Step 2: Exhausted UI**

  When exhausted, the progress shows "Your payment is still being processed" and a "Check again" button that restarts the polling with a fresh attempt count.

- [x] **Step 3: Tests**

  - Exhausted polling shows "Check again" and the transaction stays `PENDING` in the state.
  - "Check again" polls again from attempt 1.
  - A successful payment starts polling.

- [ ] **Step 4: Manual check** (done in the browser check of task 08a, which covers the full flow up to the result)

  Against the fixtures server, which approves after 3 polls, and if possible against a local backend with the sandbox:
  - `4242 4242 4242 4242` ends in `APPROVED`;
  - `4111 1111 1111 1111` ends in `DECLINED`.

- [x] **Step 5: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`.

  Commit: `feat(frontend): poll transaction status with attempt limit`

## Risk tests

- The polling limit shows "processing" with "Check again", and the transaction is not marked as failed.

## Done when

- [x] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [x] The gateway's name does not appear in the repo.
