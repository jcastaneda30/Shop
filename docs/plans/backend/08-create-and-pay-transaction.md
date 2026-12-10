# Backend 08 — UC-07 Create and pay transaction

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `POST /transactions` does three things in one request:
1. Creates the transaction in `PENDING` with its reference.
2. Reserves the stock atomically.
3. Sends the payment to the gateway with the card token.

It is idempotent by `Idempotency-Key`. This is the core of the checkout.

**Use cases:** UC-07 `CreateAndPayTransactionUseCase`.

**Requirements covered:**
- "Create a transaction in PENDING in your backend API and obtain a transaction number."
- "Call the payment gateway API to complete the payment."
- "Product exists and has availability before buying (and again right before payment)."
- "Amounts and fees are calculated in the backend, never trusted from the client."
- "Non-existent IDs, duplicated payments."
- "Card data is tokenized in the frontend; the raw card number never reaches the backend."

**Branch:** `feat/uc-07-create-and-pay-transaction` · **Depends on:** [05](05-quote.md), [06](06-checkout-config.md), [07](07-customers.md).

## Contract

[`POST /transactions`](../api-contract.md#post-transactions-uc-07), and the "duplicated payments" and "availability right before payment" rows of [How the validations in the requirements are covered](../api-contract.md#how-the-validations-in-the-requirements-are-covered).

## Order of operations

The order matters. Do not change it.

1. **Replay check:** look up `idempotencyKey`.
   - Found with the same fingerprint: return it, `replayed: true`.
   - Found with a different fingerprint: `IDEMPOTENCY_KEY_REUSED` with `transactionId` of the stored transaction.
2. **Validate:**
   - `Quantity.create`.
   - Find the product (`PRODUCT_NOT_FOUND`).
   - Find the customer (`CUSTOMER_NOT_FOUND`).
   - `ShippingAddress.create`.
3. **Price:** `calculatePurchase` from [05](05-quote.md).
4. **One database transaction, then commit:**
   - Reserve the stock with `updateMany({ where: { id, isActive: true, stock: { gte: q } }, data: { stock: { decrement: q } } })`. `count === 0` means `INSUFFICIENT_STOCK`.
   - Create the `transaction` row in `PENDING` with the amounts, the shipping snapshot, a new `reference`, `idempotencyKey`, `requestFingerprint` and `expiresAt = now + TRANSACTION_TTL_MINUTES`.
   - A `P2002` on `idempotency_key` means a concurrent duplicate. Roll back, read the stored transaction, and go back to step 1.
5. **Mark the attempt:** set `paymentAttemptedAt = now`, so the stock release job knows a payment may exist.
6. **Call the gateway** with `createPayment`, **outside** any database transaction.
7. **Record the outcome:**

   | Gateway result | Action |
   |---|---|
   | Accepted | Store `externalPaymentId`. The status stays `PENDING` |
   | Rejected (4xx: invalid token, bad signature, duplicate reference) | Mark `ERROR` with the gateway's message. The stock release job ([12](12-stock-release-job.md)) returns the stock |
   | Unavailable (timeout, 5xx, network) | Leave `PENDING`, without `externalPaymentId`. [09](09-get-and-sync-transaction.md) and [12](12-stock-release-job.md) resolve it |

8. Return the transaction (`201`).

## Gateway facts used here

Read from the gateway's docs. Check them in the sandbox.

- `POST {base}/transactions` with `Authorization: Bearer <private key>`. Body:
  - `acceptance_token`, `accept_personal_auth`;
  - `amount_in_cents`, `currency`;
  - `customer_email`, `reference`, `signature`;
  - `payment_method: { type: 'CARD', token, installments }`.
- The docs show both `CARD` and `TARJETA` for the card type. Check which one the sandbox accepts, and write the answer in the adapter.
- A new transaction returns `201` with `data.id` and `status: 'PENDING'`.
- The reference must be unique: a duplicate returns `422`.
- `signature` = lowercase hex SHA-256 of `reference + amountInCents + currency + integritySecret`. No separators.
- A card token must not be used more than once.

## Files

- Create: `src/transactions/domain/entities/transaction.ts`, `transaction.spec.ts`
- Create: `src/transactions/domain/value-objects/transaction-status.ts`, `shipping-address.ts`, `transaction-reference.ts`, and their specs
- Create: `src/transactions/domain/ports/transaction-repository.ts` (`TRANSACTION_REPOSITORY`)
- Create: `src/transactions/domain/ports/clock.ts`, `id-generator.ts`
- Create: `src/transactions/domain/errors/transaction-errors.ts`
- Create: `src/transactions/domain/services/request-fingerprint.ts` and its spec
- Modify: `src/checkout/domain/ports/payment-gateway.ts` (add `createPayment`)
- Create: `src/checkout/infrastructure/payment-gateway/integrity-signature.ts` and its spec
- Modify: `payment-gateway-adapter.ts` and its spec, `test/support/fake-payment-gateway.ts`
- Create: `src/transactions/application/use-cases/create-and-pay-transaction-use-case.ts` and its spec
- Create: `src/transactions/infrastructure/persistence/prisma-transaction-repository.ts`, `transaction-mapper.ts`, and their specs
- Create: `src/transactions/infrastructure/http/transactions.controller.ts`, `dto/create-transaction-request.dto.ts`, `dto/shipping-address.dto.ts`, `dto/payment.dto.ts`, `dto/transaction-response.dto.ts`, the controller spec
- Create: `src/transactions/infrastructure/transactions.module.ts`
- Create: `test/support/in-memory-transaction-repository.ts`, `test/transactions.e2e-spec.ts`
- Modify: `error-status-map.ts`

## Steps

- [x] **Step 1: Transaction entity**

  Tests first.
  - `Transaction.createPending(props)`: checks that the amounts add up and the quantity is valid.
  - `markPaymentAttempted(now)`.
  - `recordPaymentAccepted(externalPaymentId)`: only while `PENDING` without an external ID.
  - `recordPaymentRejected(message, now)` → `ERROR`.
  - `isFinal()`.
  - Any transition from a final status returns `err({ code: 'TRANSACTION_ALREADY_FINALIZED' })`.

  `finalize` is added in [09](09-get-and-sync-transaction.md).

- [x] **Step 2: Value objects**

  - `ShippingAddress.create`: the same rules as the DTO, enforced again in the domain.
  - `TransactionReference.generate(idGenerator, clock)`: `TX-<yyyyMMdd>-<12 random base32 chars>`, at most 64 chars.
  - `requestFingerprint(input)`: SHA-256 of a canonical JSON of `productId`, `quantity`, `customerId`, `shippingAddress` and `installments`. The card token and the acceptance tokens are left out, because a retry after a refresh may carry a new token.

- [x] **Step 3: Repository port**

  ```ts
  export interface TransactionRepository {
    findByIdempotencyKey(key: string): Promise<Transaction | null>;
    findById(id: string): Promise<Transaction | null>;
    reserveStockAndCreate(transaction: Transaction): Promise<Result<Transaction, InsufficientStock | DuplicateIdempotencyKey>>;
    save(transaction: Transaction): Promise<void>; // conditional on the previous status; see step 7
  }
  ```

- [x] **Step 4: Gateway port**

  ```ts
  createPayment(request: {
    reference: string; amountInCents: number; currency: 'COP'; customerEmail: string;
    cardToken: string; installments: number; acceptanceToken: string; personalDataAuthToken: string;
  }): Promise<Result<{ externalPaymentId: string; status: TransactionStatus }, PaymentRejected | PaymentGatewayUnavailable>>;
  ```

  `PaymentRejected = { code: 'PAYMENT_REJECTED'; reason: string }`. This error is internal: the HTTP response is `201` with status `ERROR`.

- [x] **Step 5: Failing use case tests**

  Using in-memory fakes for every port. One test per branch of [Order of operations](#order-of-operations):
  - Happy path: `201`, the gateway is called once with the amount from `calculatePurchase` and the stored customer email, and `externalPaymentId` is stored.
  - Replay with the same key and body: the stored transaction with `replayed: true`, and the gateway is not called.
  - Same key with a different body: `IDEMPOTENCY_KEY_REUSED`, with `details.transactionId`; the gateway is not called.
  - Unknown product, unknown customer, invalid quantity: each error code, and no gateway call.
  - Not enough stock: `INSUFFICIENT_STOCK`, no transaction created, no gateway call.
  - Gateway rejects: the transaction is `ERROR` with the message, and `stockReleasedAt` stays null (the job handles it).
  - Gateway unavailable: `PENDING`, no `externalPaymentId`, `paymentAttemptedAt` set.

  Run: `npm test -- create-and-pay`. Expected: FAIL.

- [x] **Step 6: Implement the use case**

  Chain the steps with `andThenAsync`, keeping one private method per step, so `execute` reads like the order of operations. Return `{ transaction, replayed }`.

- [x] **Step 7: Prisma adapter**

  `reserveStockAndCreate` uses an interactive `prisma.$transaction(async (tx) => ...)` with the conditional `updateMany` on the product, then `tx.transaction.create`. It maps `P2002` on `idempotency_key` to `DuplicateIdempotencyKey`.

  `save` writes the changed fields with `updateMany({ where: { id, status: previousStatus } })`, and returns whether the row was updated.

  Specs use a mocked Prisma and cover `count` 0 and 1, `P2002`, and the conditional save.

- [x] **Step 8: Gateway adapter `createPayment`**

  - `IntegritySignature.sign(reference, amountInCents, currency, secret)`. Test it with the example from the gateway's docs: reference `sk8-438k4-xmxm392-sn2m2`, amount `4990000`, currency `COP`, and a known secret, compared against the documented hash.
  - The adapter maps:
    - 201 to accepted;
    - 4xx to `PaymentRejected`, with the gateway's error message and without the request body;
    - 5xx, timeout or invalid JSON to `PaymentGatewayUnavailable`.
  - The card token and the signature are never logged.

- [x] **Step 9: DTOs and controller**

  - `CreateTransactionRequestDto`, `ShippingAddressDto` and `PaymentDto` exactly as in the contract, with `@ValidateNested()` and `@Type()`.
  - `@IdempotencyKey(IdempotencyKeyPipe)` from [02](02-shared-kernel.md).
  - Status `201`, or `200` when `replayed`.
  - Map the output to `TransactionResponseDto`.

  Controller spec:
  - the DTO to input mapping,
  - 201 versus 200,
  - each error code to its status.

- [x] **Step 10: E2E**

  With `FakePaymentGateway` and the seeded database:
  - The happy path returns 201 `PENDING`, and the product's stock went down by the quantity.
  - The same request again returns 200, the same ID, and the fake gateway counted one call.
  - A body with `totalInCents` returns 400.
  - A missing `Idempotency-Key` returns 400 `IDEMPOTENCY_KEY_REQUIRED`.
  - **Last unit:** two parallel requests (`Promise.all`) with different keys for a product with stock 1. Exactly one gets 201 and the other gets 409, and the stock ends at 0, never −1.

- [ ] **Step 11: Manual sandbox check** (pending: needs the real sandbox keys; the adapter sends `CARD` until it is checked)

  Use the real adapter and a token from the sandbox:
  - Tokenize `4242 4242 4242 4242` with `curl` against `/tokens/cards` and the public key.
  - Call `POST /transactions` and check that the gateway's dashboard, or `GET /transactions/<id>` at the gateway, shows the payment.

  Write the observed card `type` value (`CARD` or `TARJETA`) in the adapter.

- [x] **Step 12: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commits:
  - `feat(backend): add transaction entity and value objects`
  - `feat(backend): add atomic stock reservation in prisma transaction repository`
  - `feat(backend): add payment creation and integrity signature to payment gateway adapter`
  - `feat(backend): add create and pay transaction use case and endpoint`

## Risk tests

- Two purchases of the last unit at the same time: one succeeds, the stock never goes below zero.
- Double click (same key twice, also in parallel): one transaction, one gateway call.
- The client sends amounts: rejected, and the charged total is always `calculatePurchase`.
- Not enough stock: no transaction and no gateway call.
- The gateway call never runs inside a database transaction.

## Done when

- [x] The card token is not stored in the database and never appears in the logs.
- [x] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [x] The gateway's name does not appear in the repo.
