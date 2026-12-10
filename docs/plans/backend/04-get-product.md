# Backend 04 — UC-02 Get product

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `GET /products/:id` returns a product with its description, price, stock and all its image URLs ordered by position, or 404.

**Use cases:** UC-02 `GetProductUseCase`.

**Requirements covered:**
- "Create a UI or page to show the product and units available in the stock from your store (with description and price)."
- "Non-existent IDs."
- "Images must render fast." The backend sends every URL with its width and height; the frontend decides what to download.

**Branch:** `feat/uc-02-get-product` · **Depends on:** [03](03-list-products.md).

## Contract

[`GET /products/:id`](../api-contract.md#get-productsid-uc-02).

## Files

- Create: `src/products/domain/errors/product-errors.ts` (`ProductNotFound = { code: 'PRODUCT_NOT_FOUND'; productId: string }`)
- Modify: `src/products/domain/ports/product-repository.ts` (add `findById(id): Promise<Product | null>`)
- Create: `src/products/application/use-cases/get-product-use-case.ts`, `get-product-use-case.spec.ts`
- Modify: `prisma-product-repository.ts`, `test/support/in-memory-product-repository.ts`, `products.controller.ts`, `products.module.ts`
- Create: `dto/product-response.dto.ts`
- Modify: `src/shared/infrastructure/http/error-status-map.ts` (`PRODUCT_NOT_FOUND` → 404)
- Modify: `test/products.e2e-spec.ts`

## Steps

- [ ] **Step 1: Failing use case test**

  - An active product returns `ok` with every image, sorted by position, and URLs built by the `ImageUrlBuilder`.
  - An unknown ID returns `err({ code: 'PRODUCT_NOT_FOUND' })`.
  - An inactive product also returns `PRODUCT_NOT_FOUND`.

  Run: `npm test -- get-product`. Expected: FAIL.

- [ ] **Step 2: Implement**

  The repository returns `null` for "not found". The use case turns it into `err`. Run the test. Expected: PASS.

- [ ] **Step 3: Adapter**

  `findById` uses `findFirst({ where: { id, isActive: true }, include: { images: { orderBy: { position: 'asc' } } } })`. Spec it with a mocked Prisma, covering found and not found.

- [ ] **Step 4: Controller**

  `@Get(':id')` with `ParseUUIDPipe({ version: '4' })`. Map the output to `ProductResponseDto`. Add `PRODUCT_NOT_FOUND` → 404 to the error map. The controller spec covers 200 and 404.

- [ ] **Step 5: E2E**

  - A seeded ID returns 200 and the images in order.
  - A random UUID returns 404 `PRODUCT_NOT_FOUND`.
  - `not-a-uuid` returns 400 `VALIDATION_ERROR`.

- [ ] **Step 6: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commit: `feat(backend): add get product use case and endpoint`

## Risk tests

- Non-existent, inactive and malformed IDs each return the right status and code.

## Done when

- [ ] The response matches the contract field by field.
- [ ] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [ ] The gateway's name does not appear in the repo.
