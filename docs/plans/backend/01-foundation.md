# Backend 01 — Foundation: database, Prisma, config, seed

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Have a local PostgreSQL and LocalStack running with Docker Compose, the Prisma schema of the updated data model with its first migration, an idempotent seed of dummy products, and a typed config module that refuses to start with missing env vars.

**Use cases:** none (infrastructure).

**Requirements covered:**
- "PostgreSQL for database; data model design in the README.md."
- "You can use any type of ORM and serialization library."
- "The database must be seeded with dummy Products. There's NO need for an endpoint to create new products."
- "Keys and secrets in environment variables (`.env`), never in the repository."
- "Use the UAT sandbox API URL and sandbox keys provided for the test, loaded from environment variables."

**Branch:** `chore/be-foundation` · **Depends on:** nothing.

## Contract

None directly. This task creates the tables every endpoint reads.

## Data model changes

These change [../../../backend/docs/database/](../../../backend/docs/database/README.md) and must be reflected in `schema.dbml` and the README in this task:

- **Remove the `address` table.** The shipping address is a snapshot on `transaction`: `shipping_recipient_name`, `shipping_recipient_phone`, `shipping_address_line_1`, `shipping_address_line_2`, `shipping_city`, `shipping_region`, `shipping_postal_code`, `shipping_country`.
- **`delivery`** loses its address columns. It keeps `id`, `transaction_id` (unique), `status`, `shipped_at`, `delivered_at`, `created_at` and `updated_at`, and reads the address from its transaction.
- **`transaction`** gains:
  - `idempotency_key uuid unique not null`.
  - `request_fingerprint varchar(64) not null`: a SHA-256 of the normalized request body, used to detect a reused key.
  - `stock_released_at timestamptz null`: when the stock release job returned this transaction's units.
  - `payment_attempted_at timestamptz null`: when the payment was sent to the gateway. If it is set and there is no `external_payment_id`, the gateway may have the payment, so the job must not expire it blindly.
  - A partial index for the stock release job: `WHERE status IN ('DECLINED','VOIDED','ERROR') AND stock_released_at IS NULL`.
  - An index on `(status, expires_at)`.
- **`product_image.url`** becomes `object_key varchar(300)`. The URL is built from `IMAGES_BASE_URL`.
- **Stock rules** in the README: stock is reserved when the transaction is created, a failed transaction's stock is returned by the stock release job exactly once, and an approved transaction keeps it.

## Files

- Create: `backend/docker-compose.yml`, `backend/prisma/schema.prisma`, `backend/prisma/migrations/*`, `backend/prisma/seed.ts`, `backend/prisma/seed-data.ts`
- Create: `backend/src/shared/infrastructure/prisma/prisma.service.ts`, `prisma.module.ts` and their specs
- Create: `backend/src/shared/infrastructure/config/app-config.ts`, `config.module.ts`, `app-config.spec.ts`
- Modify: `backend/package.json` (Prisma scripts and the `prisma.seed` entry), `backend/.env.example`, `backend/src/app.module.ts`
- Modify: `backend/docs/database/README.md`, `backend/docs/database/schema.dbml`, `backend/README.md` (getting started)

## Steps

- [ ] **Step 1: Docker Compose**

  `docker-compose.yml` with two services:
  - `postgres` (`postgres:17`, port 5432, a named volume, a healthcheck).
  - `localstack` (SQS and S3, port 4566), with an init script in `backend/localstack/init.sh` that creates:
    - the queue `payment-events` and its DLQ `payment-events-dlq` (`maxReceiveCount` 5),
    - the bucket `product-images`.

  Run: `docker compose up -d && docker compose ps`. Expected: both services healthy.

- [ ] **Step 2: Install Prisma**

  Run: `npm i -D prisma && npm i @prisma/client`. Follow the current Prisma guide for NestJS on a CommonJS project. If the installed major needs a driver adapter, also install `@prisma/adapter-pg` and `pg`.

  Add `DATABASE_URL` to `.env.example`.

- [ ] **Step 3: Write the schema**

  `prisma/schema.prisma` with:
  - Models `Customer`, `Product`, `ProductImage`, `Transaction` and `Delivery`.
  - Enums `TransactionStatus` and `DeliveryStatus`.
  - PascalCase models and camelCase fields, mapped to the snake_case tables and columns with `@@map` and `@map`.
  - Money as `Int`, keys as `String @id @db.Uuid @default(uuid())`, dates as `DateTime @db.Timestamptz`.

  Every column, unique constraint and index listed in [Data model changes](#data-model-changes) and in the current `schema.dbml`. Prisma cannot declare the partial index, so it is added by hand to the generated migration SQL.

- [ ] **Step 4: Create the first migration**

  Run: `npx prisma migrate dev --name init`. Add the partial index to the generated `migration.sql`, then run `npx prisma migrate reset --force`.
  Expected: the migration applies cleanly, and `\d transaction` in `psql` shows the indexes.

- [ ] **Step 5: Failing test for the config**

  `app-config.spec.ts`:
  - `loadAppConfig(env)` returns a typed object when every variable is present.
  - It returns a failed `Result`, or throws at startup, listing **all** missing or invalid variables when they are not.

  Variables:
  - `PORT`, `DATABASE_URL`, `CORS_ORIGIN`
  - `PAYMENT_GATEWAY_BASE_URL`, `PAYMENT_GATEWAY_PUBLIC_KEY`, `PAYMENT_GATEWAY_PRIVATE_KEY`, `PAYMENT_GATEWAY_INTEGRITY_SECRET`, `PAYMENT_GATEWAY_EVENTS_SECRET`
  - `BASE_FEE_IN_CENTS`, `DELIVERY_FEE_IN_CENTS`
  - `TRANSACTION_TTL_MINUTES` (default 15), `STOCK_RELEASE_INTERVAL_MS` (default 1000)
  - `IMAGES_BASE_URL`
  - `AWS_REGION`, `AWS_ENDPOINT_URL` (only locally), `PAYMENT_EVENTS_QUEUE_URL`

  Fees are non-negative integers. URLs are valid. The gateway base URL must contain `sandbox`, so production can never be used by mistake.

  Run: `npm test -- app-config`. Expected: FAIL, module not found.

- [ ] **Step 6: Implement the config module**

  A pure `loadAppConfig(env: Record<string, string | undefined>)` function, plus a global `ConfigModule` that provides it under the `APP_CONFIG` token. Domain and application code never read `process.env`.

  Run the test again. Expected: PASS. Fill `.env.example` with placeholders for every variable (sandbox URL, `pub_test_...`, `prv_test_...`).

- [ ] **Step 7: PrismaService**

  `PrismaService` extends the generated client and implements `OnModuleInit` (`$connect`) and `OnModuleDestroy` (`$disconnect`). `PrismaModule` is global. The spec checks that connect and disconnect are called.

- [ ] **Step 8: Seed**

  `prisma/seed-data.ts` defines 20 dummy products with fixed UUIDs, so the pagination of 15 has two pages. Each product has:
  - a name, a description, a price in cents (COP) and a stock between 0 and 25 (at least one product with 0 stock and one with 1),
  - two to five images with an `object_key` (`products/<productId>/<position>.webp`), alt text, width and height.

  `prisma/seed.ts` upserts by ID, so it can run many times.

  Run: `npx prisma db seed` twice. Expected: 20 products both times.

  The image files are added to the repo in `backend/prisma/seed-images/`: WebP, about 800 × 800, under 100 KB, free to use. They are uploaded to the bucket by `npm run seed:images`, a small script using `@aws-sdk/client-s3` that works against LocalStack locally and against the real bucket in [14](14-deploy-ecs.md).

- [ ] **Step 9: Update the data model docs**

  Update `schema.dbml`, the Mermaid diagram, the tables and the business rules in `backend/docs/database/README.md` with every change in [Data model changes](#data-model-changes). Update `backend/README.md` (getting started: `docker compose up -d`, `cp .env.example .env`, `npx prisma migrate dev`, `npx prisma db seed`, `npm run seed:images`).

- [ ] **Step 10: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov`. Expected: all PASS, coverage ≥ 80 %.

  Commits (one per logical step):
  - `chore(backend): add docker compose with postgres and localstack`
  - `feat(backend): add prisma schema, first migration and seed`
  - `feat(backend): add typed config module with env validation`
  - `docs(backend): update data model with shipping snapshot and stock release`

## Risk tests

- Missing or invalid env vars stop the app at startup, with every problem listed at once.
- A production gateway URL is rejected.
- Running the seed twice does not duplicate products or images.

## Done when

- [ ] `docker compose up -d`, `npx prisma migrate reset --force` and `npx prisma db seed` work from a clean clone.
- [ ] The schema matches `schema.dbml` and the README of the data model.
- [ ] `.env.example` lists every variable with placeholders; `.env` is not committed.
- [ ] `npm run lint`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
