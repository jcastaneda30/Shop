# Backend 10 — UC-10 Get delivery

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expose the delivery assigned to an approved transaction, by its own ID and through its transaction. The address comes from the transaction's shipping snapshot.

**Use cases:** UC-10 `GetDeliveryUseCase`.

**Requirements covered:**
- "The API must have stock, transactions, customers and deliveries."
- "Assign the product that will be delivered to the customer."
- "Non-existent IDs."

**Branch:** `feat/uc-10-deliveries` · **Depends on:** [09](09-get-and-sync-transaction.md).

## Contract

[`GET /deliveries/:id` and `GET /transactions/:id/delivery`](../api-contract.md#deliveries).

## Files

- Create: `src/deliveries/domain/value-objects/delivery-view.ts`: the delivery with its shipping address, as a read model
- Modify: `src/deliveries/domain/ports/delivery-repository.ts` (add `findById` and `findByTransactionId`, both returning `DeliveryView | null`)
- Create: `src/deliveries/domain/errors/delivery-errors.ts` (`DELIVERY_NOT_FOUND`)
- Create: `src/deliveries/application/use-cases/get-delivery-use-case.ts` and its spec
- Create: `src/deliveries/infrastructure/persistence/prisma-delivery-repository.ts`, `delivery-mapper.ts`, and their specs
- Create: `src/deliveries/infrastructure/http/deliveries.controller.ts`, `dto/delivery-response.dto.ts`, the controller spec
- Modify: none in the transactions controller: `GET /transactions/:id/delivery` lives in `deliveries.controller.ts`, so the deliveries module depends on the transactions module and not the other way around
- Create: `src/deliveries/infrastructure/deliveries.module.ts`
- Create: `test/support/in-memory-delivery-repository.ts`, `test/deliveries.e2e-spec.ts`
- Modify: `error-status-map.ts`

## Steps

- [x] **Step 1: Failing use case tests**

  `execute({ by: 'id', deliveryId })` and `execute({ by: 'transaction', transactionId })`:
  - Found: the view.
  - Unknown delivery: `DELIVERY_NOT_FOUND`.
  - Transaction exists but is not approved: `DELIVERY_NOT_FOUND`.
  - Unknown transaction: `TRANSACTION_NOT_FOUND`. The use case uses `TransactionRepository.findById` from [08](08-create-and-pay-transaction.md).

- [x] **Step 2: Implement**

- [x] **Step 3: Prisma adapter and mapper**

  `findUnique({ where: { id }, include: { transaction: true } })`. The mapper takes the `shipping_*` fields of the transaction. Specs cover found and not found.

- [x] **Step 4: Controllers**

  - `GET /deliveries/:id` and `GET /transactions/:id/delivery`, both with `ParseUUIDPipe`, both mapped to `DeliveryResponseDto`.
  - The recipient's phone is masked with `maskPhone` from [07](07-customers.md).

- [x] **Step 5: E2E**

  - Approve a transaction through the fake gateway. Both routes return 200 with the same delivery and a masked phone.
  - A declined transaction returns 404 `DELIVERY_NOT_FOUND` at `/transactions/:id/delivery`.
  - Unknown IDs return 404, malformed ones 400.

- [x] **Step 6: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commit: `feat(backend): add get delivery use case and endpoints`

## Risk tests

- A delivery exists only for an approved transaction.
- The full recipient phone is never returned.

## Done when

- [x] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [x] The gateway's name does not appear in the repo.
