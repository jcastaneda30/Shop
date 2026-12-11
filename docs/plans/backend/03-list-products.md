# Backend 03 — UC-01 List products

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `GET /products` returns active products in pages of 15, optionally filtered by name, with the main image of each product. This is the first full slice of the hexagonal structure: entity, port, use case, Prisma adapter, mapper, DTOs, controller and module.

**Use cases:** UC-01 `ListProductsUseCase`.

**Requirements covered:**
- Frontend flow step "0. List of products".
- "The API must have stock ... performing different types of requests, with correct use of HTTP methods and status codes."

**Branch:** `feat/uc-01-list-products` · **Depends on:** [02](02-shared-kernel.md).

## Contract

[`GET /products`](../api-contract.md#get-products-uc-01).

## Files

- Create: `src/products/domain/entities/product.ts`, `product.spec.ts`
- Create: `src/products/domain/value-objects/product-image.ts`
- Create: `src/products/domain/ports/product-repository.ts` (interface and `PRODUCT_REPOSITORY` token)
- Create: `src/products/domain/ports/image-url-builder.ts` (interface and `IMAGE_URL_BUILDER` token)
- Create: `src/products/application/use-cases/list-products-use-case.ts`, `list-products-use-case.spec.ts`
- Create: `src/products/infrastructure/persistence/prisma-product-repository.ts`, `product-mapper.ts`, and their specs
- Create: `src/products/infrastructure/images/cdn-image-url-builder.ts` and its spec
- Create: `src/products/infrastructure/http/products.controller.ts`, `dto/list-products-query.dto.ts`, `dto/product-list-response.dto.ts`, `dto/product-summary-response.dto.ts`, `dto/image-response.dto.ts`, and the controller spec
- Create: `src/products/infrastructure/products.module.ts`
- Create: `test/products.e2e-spec.ts`
- Create: `test/support/in-memory-product-repository.ts`, the fake shared by later use case specs

## Steps

- [x] **Step 1: Product entity**

  Test, then implement, `Product.create(props): Result<Product, ProductError>` with these invariants:
  - the name is not empty;
  - `priceInCents` is a positive integer;
  - `stock` is an integer ≥ 0;
  - images are sorted by position.

  Expose `mainImage()`, returning the image at position 0 or `null`.

- [x] **Step 2: Ports**

  ```ts
  export interface ProductRepository {
    findPage(query: { page: number; pageSize: number; search?: string }): Promise<{ items: Product[]; totalItems: number }>;
    // findById is added in 04
  }
  export interface ImageUrlBuilder { build(objectKey: string): string }
  ```

- [x] **Step 3: Failing use case test**

  `list-products-use-case.spec.ts`, with `InMemoryProductRepository` and a fake `ImageUrlBuilder`:
  - returns page 1 with 15 items and the right `totalPages` when there are 20 products;
  - page 2 has 5 items;
  - a page past the end returns an empty list, not an error;
  - `search` is passed to the repository;
  - each item has its main image URL, or `null`.

  Run: `npm test -- list-products`. Expected: FAIL.

- [x] **Step 4: Implement the use case**

  `execute({ page, search }): Promise<Result<ProductPage, never>>`. The page size is the constant `PRODUCTS_PAGE_SIZE = 15`. Run the test. Expected: PASS.

- [x] **Step 5: Prisma adapter and mapper**

  - `PrismaProductRepository.findPage` runs `findMany` and `count` in one `$transaction([...])`:
    - `where: { isActive: true, name: { contains: search, mode: 'insensitive' } }`,
    - `orderBy: { name: 'asc' }`, `skip`, `take`,
    - `include: { images: { where: { position: 0 } } }`.
  - `ProductMapper.toDomain` converts the Prisma records to entities.

  Specs use a mocked `PrismaService` and check the query arguments, with and without `search`.

- [x] **Step 6: Image URL builder**

  `CdnImageUrlBuilder` joins `IMAGES_BASE_URL` and the object key, avoiding double slashes. Spec it.

- [x] **Step 7: DTOs, controller and module**

  - `ListProductsQueryDto` as in the contract.
  - Response DTOs with `@ApiProperty` (Swagger is wired in [13](13-quality-and-security.md); the decorators can be added now).
  - The controller maps the query DTO to the input, calls `execute` and maps the output with `sendResult`.
  - `ProductsModule` wires the use case with `useFactory` and the tokens, as shown in `backend/AGENTS.md`.

  The controller spec mocks the use case and checks the mapping.

- [x] **Step 8: E2E test**

  `test/products.e2e-spec.ts` runs against the seeded local database. Use a separate `DATABASE_URL` for tests; document it in the README.
  - `GET /products` returns 200 with 15 items and `totalPages: 2`.
  - `?page=2` returns 5 items.
  - `?search=HEAD` finds a product named "Wireless Headphones".
  - `?search=zzz` returns 200 and `[]`.
  - `?page=0` and `?page=abc` return 400 `VALIDATION_ERROR`.

- [x] **Step 9: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commits:
  - `feat(backend): add product entity and repository port`
  - `feat(backend): add list products use case`
  - `feat(backend): add prisma product repository and products endpoint`

## Risk tests

- Inactive products never appear.
- Characters such as `%` and `_` in `search` are searched for literally, not used as wildcards. Prisma's `contains` does **not** escape them (checked with Prisma 7), so the repository escapes `%`, `_` and `\` itself; a unit test and an e2e test prove it.

## Done when

- [x] No Prisma or Nest import exists in `src/products/domain` or `src/products/application`.
- [x] The response matches the contract exactly, field by field.
- [x] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [x] The gateway's name does not appear in the repo.
