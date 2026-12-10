# Backend 09 — UC-08 Get transaction (sync-on-read), UC-09 Finalize transaction

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- `GET /transactions/:id` returns the transaction. When it is still `PENDING` and was sent to the gateway, it first asks the gateway for the status with the private key.
- `FinalizeTransactionUseCase` applies a final status exactly once:
  - `APPROVED` creates the delivery;
  - any other final status only records the status (the stock release job returns the stock).

**Use cases:** UC-08 `GetTransactionUseCase`, UC-09 `FinalizeTransactionUseCase`.

**Requirements covered:**
- "Once payment is completed or failed: update the transaction with the transaction result in your Backend; assign the product that will be delivered to the customer; update the stock of your product."
- "Check the final transaction status from the backend (polling the gateway with the private key)."
- "Non-existent IDs ... transactions already finalized."

**Branch:** `feat/uc-08-get-and-sync-transaction` · **Depends on:** [08](08-create-and-pay-transaction.md).

## Contract

[`GET /transactions/:id`](../api-contract.md#get-transactionsid-uc-08) and the "transactions already finalized" row of [How the validations in the requirements are covered](../api-contract.md#how-the-validations-in-the-requirements-are-covered).

## Gateway facts used here

- `GET {base}/transactions/{externalPaymentId}` with `Authorization: Bearer <private key>`. The public key returns 404.
- Statuses: `PENDING`, `APPROVED`, `DECLINED`, `VOIDED`, `ERROR`. All but `PENDING` are final. `status_message` holds the reason.

## Files

- Modify: `transaction.ts` (add `finalize(status, message, now)`) and its spec
- Create: `src/deliveries/domain/entities/delivery.ts`, `delivery.spec.ts`
- Create: `src/deliveries/domain/ports/delivery-repository.ts` (`DELIVERY_REPOSITORY`; read side in [10](10-deliveries.md))
- Modify: `transaction-repository.ts` (add `finalize(...)`)
- Modify: `payment-gateway.ts` (add `getPaymentStatus(externalPaymentId)`), `payment-gateway-adapter.ts`, `fake-payment-gateway.ts`
- Create: `src/transactions/application/use-cases/finalize-transaction-use-case.ts`, `get-transaction-use-case.ts`, and their specs
- Modify: `prisma-transaction-repository.ts` and its spec, `transactions.controller.ts`, `transactions.module.ts`
- Modify: `test/transactions.e2e-spec.ts`

## Steps

- [ ] **Step 1: `Transaction.finalize`**

  Tests first:
  - `PENDING` to any final status sets `status`, `statusMessage` and `finalizedAt`.
  - A final transaction returns `err({ code: 'TRANSACTION_ALREADY_FINALIZED' })`.
  - `PENDING` to `PENDING` is not a change.

- [ ] **Step 2: Delivery entity**

  `Delivery.createFor(transaction)` only works for an `APPROVED` transaction, and starts in delivery status `PENDING`.

- [ ] **Step 3: Repository `finalize`**

  ```ts
  finalize(input: { transactionId: string; status: FinalStatus; statusMessage: string | null; finalizedAt: Date; delivery: Delivery | null }):
    Promise<Result<Transaction, TransactionAlreadyFinalized>>;
  ```

  The adapter runs one `prisma.$transaction`:
  1. `updateMany({ where: { id, status: 'PENDING' }, data: { status, statusMessage, finalizedAt } })`.
  2. If `count === 0`, return `TRANSACTION_ALREADY_FINALIZED`.
  3. If `delivery`, `tx.delivery.create(...)`. The unique `transaction_id` stops a second delivery even if two calls race.

  The stock is **not** touched here. It was reserved at creation, and [12](12-stock-release-job.md) returns it for failed transactions.

- [ ] **Step 4: Failing tests for `FinalizeTransactionUseCase`**

  - `APPROVED` finalizes and creates one delivery.
  - `DECLINED`, `VOIDED` and `ERROR` finalize without a delivery.
  - Finalizing twice: the second call returns `TRANSACTION_ALREADY_FINALIZED`, and there is still one delivery.
  - An unknown ID returns `TRANSACTION_NOT_FOUND`.

  Callers (UC-08 and UC-11) treat `TRANSACTION_ALREADY_FINALIZED` as success.

- [ ] **Step 5: Gateway `getPaymentStatus`**

  `getPaymentStatus(externalPaymentId): Promise<Result<{ status; statusMessage }, PaymentGatewayUnavailable>>`, using the private key. The adapter spec covers 200 for each status, 404, 5xx and a timeout.

- [ ] **Step 6: Failing tests for `GetTransactionUseCase`**

  - Final: returned from the database, and the gateway is **not** called.
  - `PENDING` with `externalPaymentId`, gateway returns `APPROVED`: finalized, and the returned transaction is `APPROVED` with a `deliveryId`.
  - `PENDING` with `externalPaymentId`, gateway still `PENDING`: returned as is.
  - `PENDING`, gateway unavailable: the stored transaction is returned (not an error).
  - `PENDING` without `externalPaymentId`: returned as is ([12](12-stock-release-job.md) resolves it).
  - Unknown ID: `TRANSACTION_NOT_FOUND`.

- [ ] **Step 7: Implement both use cases and the endpoint**

  `@Get(':id')` with `ParseUUIDPipe`. The response includes `deliveryId`, which the mapper reads from the delivery relation. Add `TRANSACTION_NOT_FOUND` → 404.

- [ ] **Step 8: E2E**

  With `FakePaymentGateway` scripted per test:
  - Create a transaction, script `APPROVED`, then `GET`: `APPROVED`, `deliveryId` set, one row in `delivery`, and the stock still reduced.
  - `GET` again: the fake gateway is not called a second time.
  - Script `DECLINED`: `DECLINED`, no delivery, `stock_released_at` null (the job returns it in [12](12-stock-release-job.md)).
  - An unknown ID returns 404, a malformed one 400.

- [ ] **Step 9: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commits:
  - `feat(backend): add idempotent finalize transaction use case with delivery creation`
  - `feat(backend): add get transaction with sync-on-read`

## Risk tests

- A transaction synced twice as `APPROVED` (polling and webhook): one delivery, and the status changes once.
- The gateway does not answer: the transaction stays `PENDING`, never failed because of a timeout.
- A final transaction is never sent to the gateway again.

## Done when

- [ ] `FinalizeTransactionUseCase` is exported for [11](11-payment-events-consumer.md).
- [ ] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [ ] The gateway's name does not appear in the repo.
