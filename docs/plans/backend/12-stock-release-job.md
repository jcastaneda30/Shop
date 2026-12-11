# Backend 12 — UC-12 Stock release job

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A job inside the backend runs every second. Each run:
1. expires stale `PENDING` transactions;
2. returns to the product the stock of every failed transaction, exactly once.

**Use cases:** UC-12 `ReleaseStockUseCase`.

**Requirements covered:**
- "Once payment is completed or failed: ... update the stock of your product."
- "Transactions already finalized": stock is never returned twice.

**Branch:** `feat/uc-12-stock-release-job` · **Depends on:** [09](09-get-and-sync-transaction.md).

## Contract

[Not part of the HTTP API](../api-contract.md#not-part-of-the-http-api), and the "stock of failed transactions" row of [How the validations in the requirements are covered](../api-contract.md#how-the-validations-in-the-requirements-are-covered).

## What one run does

1. **Expire.** Find `PENDING` transactions with `expires_at < now()` and `external_payment_id IS NULL`, at most 100 per run.
   - If `payment_attempted_at` is null, the payment was never sent: finalize as `ERROR` with `statusMessage: 'EXPIRED'`, through `FinalizeTransactionUseCase`.
   - If `payment_attempted_at` is set, the gateway may have the payment (the call in [08](08-create-and-pay-transaction.md) timed out):
     - wait one more TTL;
     - if the gateway can be searched by reference (check this in the sandbox), ask it first and finalize with its answer. Not implemented: searching by reference is not confirmed, and the port has no such operation;
     - otherwise finalize as `ERROR` with `statusMessage: 'EXPIRED_UNCONFIRMED'`, and log a warning naming the transaction.
2. **Release.** Find transactions with `status IN ('DECLINED','VOIDED','ERROR')` and `stock_released_at IS NULL`, at most 100 per run, using the partial index from [01b](01b-database-prisma.md). For each one, in one database transaction:
   - `updateMany({ where: { id, stockReleasedAt: null }, data: { stockReleasedAt: now } })`;
   - only if `count === 1`, `product.update({ where: { id: productId }, data: { stock: { increment: quantity } } })`.

   With several ECS tasks running the job at once, only one can win the first update, so the stock is returned once.

Runs never overlap. If a run is still going when the next tick comes, the tick is skipped.

## Files

- Modify: `transaction-repository.ts` (add `findExpiredPending({ now, attemptedBefore }, limit)`, `findFailedWithUnreleasedStock(limit)`, `releaseStock(transaction, now): Promise<boolean>`)
- Create: `src/transactions/application/use-cases/release-stock-use-case.ts` and its spec
- Create: `src/transactions/infrastructure/scheduling/stock-release-scheduler.ts` and its spec
- Modify: `prisma-transaction-repository.ts` and its spec, `transactions.module.ts`
- Create: `test/stock-release.e2e-spec.ts` (its own app, with a 200 ms interval; the other e2e tests set the interval to one hour so the job does not race their assertions)

## Steps

- [x] **Step 1: Failing use case tests**

  `ReleaseStockUseCase.execute(now)`, using in-memory fakes and a fake clock. It returns `{ expired, released }` counts.
  - A `PENDING` transaction past `expiresAt`, never attempted: becomes `ERROR`/`EXPIRED`, then its stock is released in the same run.
  - A `PENDING` transaction past `expiresAt` but attempted less than one more TTL ago: untouched.
  - A `PENDING` transaction not yet expired: untouched.
  - A `DECLINED` transaction with `stockReleasedAt` null: stock increased by its quantity, and `stockReleasedAt` set.
  - The same transaction in the next run: not released again.
  - `APPROVED`: never released.
  - `releaseStock` returning `false` (another task won): counted as not released, and no error.

- [x] **Step 2: Implement the use case**

- [x] **Step 3: Prisma adapter**

  `releaseStock` is one `$transaction` with the conditional update and then the increment. Its spec covers `count` 0 (no increment) and 1 (increment).

- [x] **Step 4: Scheduler (driving adapter)**

  `StockReleaseScheduler` implements `OnApplicationBootstrap` and `OnApplicationShutdown`:
  - It runs `setInterval(tick, config.stockReleaseIntervalMs)`.
  - A `running` flag skips overlapping ticks.
  - Errors are logged and never crash the app.
  - The interval is cleared on shutdown.

  No new library: one fixed interval does not need `@nestjs/schedule`.

  Specs with Jest fake timers:
  - it ticks every interval;
  - it skips a tick while one is running;
  - it logs and continues after an error;
  - it stops on shutdown.

- [x] **Step 5: E2E**

  With a short `STOCK_RELEASE_INTERVAL_MS` in the test env:
  - A `DECLINED` transaction: within 3 s the product's stock is back, and `stock_released_at` is set.
  - Run the release twice by hand: the stock is increased once.
  - Two app instances against the same database: each failed transaction is released once. Covered instead by three manual runs racing the job in one app; the conditional update is the same.

- [x] **Step 6: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commits:
  - `feat(backend): add release stock use case for failed and expired transactions`
  - `feat(backend): run stock release job every second`

## Risk tests

- A failed payment returns its stock exactly once, even with concurrent runs.
- An approved transaction never gets its stock back.
- A transaction whose payment may exist at the gateway is not expired after only one TTL.
- A database error in one run does not stop the following runs.

## Done when

- [x] `README.md` explains the job, its interval and why the stock can lag about a second behind a failure.
- [x] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [x] The gateway's name does not appear in the repo.
