# Backend 05 — UC-03 Quote

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `GET /products/:id/quote?quantity=n` returns the product amount, base fee, delivery fee and total, all calculated by the backend, and checks that the units are available. The pricing logic lives in a domain service that [08](08-create-and-pay-transaction.md) reuses, so the summary and the charge can never disagree.

**Use cases:** UC-03 `QuotePurchaseUseCase`.

**Requirements covered:**
- "Amounts and fees are calculated in the backend, never trusted from the client."
- "Product exists and has availability before buying."
- "Show the payment summary that includes Product amount, Base fee (always added) and Delivery Fee." The frontend shows exactly these numbers.

**Branch:** `feat/uc-03-quote` · **Depends on:** [04](04-get-product.md).

## Contract

[`GET /products/:id/quote`](../api-contract.md#get-productsidquotequantity2-uc-03).

## Files

- Create: `src/shared/domain/value-objects/money.ts`, `money.spec.ts` (integer cents, `COP`, `add` and `multiply`, rejects non-integers and negatives)
- Create: `src/shared/domain/value-objects/quantity.ts`, `quantity.spec.ts` (`Quantity.create(n)`: integer from 1 to `MAX_UNITS_PER_PURCHASE = 10`)
- Create: `src/products/domain/services/pricing.ts`, `pricing.spec.ts`
- Create: `src/products/domain/ports/fee-policy.ts` (`{ baseFeeInCents; deliveryFeeInCents }` and the `FEE_POLICY` token)
- Create: `src/products/domain/errors/` additions: `InsufficientStock = { code: 'INSUFFICIENT_STOCK'; availableStock: number }`, `InvalidQuantity`
- Create: `src/products/application/use-cases/quote-purchase-use-case.ts`, `quote-purchase-use-case.spec.ts`
- Create: `src/products/infrastructure/config/config-fee-policy.ts` (reads the fees from `APP_CONFIG`)
- Create: `dto/quote-query.dto.ts`, `dto/quote-response.dto.ts`
- Modify: `products.controller.ts`, `products.module.ts`, `error-status-map.ts` (`INSUFFICIENT_STOCK` → 409, with `details.availableStock`)

## Steps

- [ ] **Step 1: Money and Quantity**

  Tests first, covering every invariant. `Quantity.create(0)`, `Quantity.create(1.5)` and `Quantity.create(11)` each return `err`.

- [ ] **Step 2: Pricing service**

  `calculatePurchase(unitPrice: Money, quantity: Quantity, fees: FeePolicy): PurchaseAmounts`, where `PurchaseAmounts` is `{ unitPriceInCents, productAmountInCents, baseFeeInCents, deliveryFeeInCents, totalInCents }`.
  - `productAmount = unitPrice × quantity`.
  - `total = productAmount + baseFee + deliveryFee`.

  The base fee is always added. The delivery fee is a flat fee per purchase. Test with the contract example: 25 000 000 × 2 + 300 000 + 1 000 000 = 51 300 000.

- [ ] **Step 3: Failing use case test**

  - Success returns the amounts and `availableStock`.
  - An unknown or inactive product returns `PRODUCT_NOT_FOUND`.
  - A quantity above the stock returns `err({ code: 'INSUFFICIENT_STOCK', availableStock })`.
  - A product with 0 stock and quantity 1 returns `INSUFFICIENT_STOCK`.

  The use case chains on the success track: `Quantity.create` → find product → check stock → `calculatePurchase`.

- [ ] **Step 4: Implement, adapter, controller**

  Wire `FEE_POLICY` with `ConfigFeePolicy`. Add `@Get(':id/quote')` with `QuoteQueryDto` (`quantity` required, 1–10). The controller spec covers 200, 400, 404 and 409.

- [ ] **Step 5: E2E**

  - The quote of a seeded product matches the formula with the fees from the test env.
  - The zero-stock product returns 409 with `details.availableStock: 0`.
  - A missing quantity, `quantity=0` and `quantity=11` return 400.

- [ ] **Step 6: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commits:
  - `feat(backend): add money and quantity value objects and pricing service`
  - `feat(backend): add quote use case and endpoint`

## Risk tests

- The total always comes from the stored price and the configured fees. Nothing in the request can change it.
- The quote does not change the stock: read the product before and after.

## Done when

- [ ] `calculatePurchase` is the only place where amounts are calculated, and it is exported for [08](08-create-and-pay-transaction.md).
- [ ] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [ ] The gateway's name does not appear in the repo.
