# AGENTS.md — backend

Guidelines for AI coding agents (and humans) working on the backend in `backend/`. Read this file before planning or writing code. If a rule here conflicts with the requirements, the requirements win: fix this file in the same pull request.

## Project

REST API for a checkout where a customer buys a product with a credit card through an external payment gateway (sandbox only). The API lists products, creates the transaction in `PENDING`, pays it with the card token sent by the frontend, syncs its final status with the gateway, updates the stock and creates the delivery.

| Source of truth | Path |
|---|---|
| Requirements and evaluation rubric | [../application_requeriments.md](../application_requeriments.md) (moves to `docs/requirements.md` in phase 0) |
| Work plan: one file per task, backend use cases UC-01 to UC-12 | [../docs/plans/backend/](../docs/plans/backend/README.md) |
| API contract shared with the frontend | [../docs/plans/api-contract.md](../docs/plans/api-contract.md) |
| Detailed plan per phase | `../docs/superpowers/plans/` |
| Data model, enums and business rules | [docs/database/README.md](docs/database/README.md) |

Before you implement a use case, find its task file in `docs/plans/backend/` and the endpoints it implements in the API contract. If the contract has to change, change it first in its own pull request.

## Hard rules

These come from the requirements. Breaking any of them fails the evaluation.

1. **Never write the payment gateway company's name** anywhere: code, comments, docs, commits, branch names or test data. Call it "payment gateway" (`PaymentGateway` port, `PaymentGatewayAdapter`, `payment-gateway`).
2. **Hexagonal architecture (Ports & Adapters).** Business logic never lives in controllers, Nest modules or Prisma code. See [Architecture](#architecture-hexagonal-ports--adapters).
3. **Railway Oriented Programming for every use case.** A use case returns a `Result`; it never throws for an expected failure. See [Railway Oriented Programming](#railway-oriented-programming).
4. **Prisma is the only ORM**, over PostgreSQL. Prisma code and Prisma types stay inside `infrastructure/`.
5. **Amounts are calculated by the backend, never taken from the client.** Request bodies never accept a price, fee or total; the use case computes them from the product price and the configured fees.
6. **Card data never reaches the backend.** The API receives only the single-use card token and the acceptance tokens. The token is passed to the gateway and is never stored or logged.
7. **Secrets live in environment variables** (`.env`), read through one config module. Only `.env.example` is versioned, with placeholder values.
8. **Jest is the only test runner**, with a global coverage threshold of **80 %** (lines, branches, functions, statements). Never lower the threshold or exclude real code from coverage to make it pass.
9. **Use only the stack listed below.** Do not add another framework, ORM, test runner or validation library without updating this file and the plan.

## Stack

- NestJS 12, TypeScript (strict), Node 26.
- PostgreSQL, run locally with `docker-compose.yml` on host port 5433.
- Prisma ORM: schema, migrations, seed and client.
- `class-validator` and `class-transformer` for request DTOs, with Nest's `ValidationPipe`.
- `helmet` and CORS configured in `main.ts`; `@nestjs/throttler` for rate limiting.
- `@nestjs/swagger` for the public API docs at `/docs`.
- AWS SDK v3: `@aws-sdk/client-sqs` (payment events) and `@aws-sdk/client-s3` (image upload script only).
- LocalStack in `docker-compose.yml` for SQS and S3 in local development and e2e tests.
- Jest + `ts-jest`, Supertest for e2e.
- ESLint + Prettier.
- Deployment: Docker image on AWS ECS Fargate, defined with AWS CDK in `../infra/`.

Each tool is added by the task that first needs it (see `docs/plans/backend/`). Until then, the commands that use it do not exist yet.

## Commands

Run them from `backend/`. Requires Node 26 and npm 11.

| Task | Command |
|---|---|
| Install | `npm ci` |
| Start PostgreSQL and LocalStack | `docker compose up -d` |
| Dev server | `npm run start:dev` |
| Create and apply a migration | `npx prisma migrate dev --name <change>` |
| Regenerate the Prisma client | `npx prisma generate` |
| Seed the products | `npx prisma db seed` |
| Upload the product images to the bucket | `npm run seed:images` |
| Unit tests | `npm test` |
| Coverage (fails below 80 %) | `npm run test:cov` |
| E2E tests | `npm run test:e2e` |
| Lint | `npm run lint` |
| Format | `npm run format` |
| Build | `npm run build` |

NestJS 12 ships as ES modules only and this project compiles to CommonJS, so the test scripts start Jest through `node --experimental-vm-modules`. Always use the npm scripts, never `jest` directly.

## Architecture (Hexagonal, Ports & Adapters)

The code is split into three layers. Dependencies point inward only:

```text
infrastructure  ──►  application  ──►  domain
(Nest, Prisma,       (use cases)       (entities, rules, ports)
 HTTP, gateway)
```

| Layer | Contains | May import |
|---|---|---|
| `domain/` | Entities, value objects, domain errors, port interfaces | Only `domain/` (its own module or `shared/domain`). No Nest, no Prisma, no HTTP, no `process.env`. |
| `application/` | Use cases (`*-use-case.ts`) and their input/output types | `domain/`. No Nest, no Prisma, no HTTP, no `process.env`. |
| `infrastructure/` | Controllers, request and response DTOs, the SQS consumer, the scheduler, Prisma repositories, mappers, the gateway adapter, config, Nest modules | Everything. It implements the ports and wires the use cases. |

- **Ports** are TypeScript interfaces in `domain/ports/`. There are two kinds:
  - Driven ports (outgoing): repositories (`ProductRepository`, `TransactionRepository`) and external services (`PaymentGateway`, `Clock`, `IdGenerator`).
  - Driving ports (incoming): the use cases themselves. Three kinds of driving adapters call a use case's `execute` method and nothing else:
    - HTTP controllers;
    - the SQS consumer of payment events (`infrastructure/messaging/`);
    - the stock release scheduler (`infrastructure/scheduling/`).
- **Adapters** live in `infrastructure/` and implement a port: `PrismaProductRepository implements ProductRepository`, `PaymentGatewayAdapter implements PaymentGateway`.
- Use cases receive their ports through the constructor, typed with the port interface, never with the adapter class.
- Domain and application code is plain TypeScript, with no decorators. The Nest module of each feature wires it with injection tokens and factory providers:

  ```ts
  // products/infrastructure/products.module.ts
  @Module({
    controllers: [ProductsController],
    providers: [
      { provide: PRODUCT_REPOSITORY, useClass: PrismaProductRepository },
      {
        provide: GetProductUseCase,
        useFactory: (products: ProductRepository) => new GetProductUseCase(products),
        inject: [PRODUCT_REPOSITORY],
      },
    ],
  })
  export class ProductsModule {}
  ```

- Injection tokens are `Symbol`s exported next to their port: `export const PRODUCT_REPOSITORY = Symbol('ProductRepository');`.
- Entities enforce their own invariants (a quantity is a positive integer, a status moves only from `PENDING` to a final status). Creating or changing an entity in an invalid way returns a failed `Result`.
- A use case may call another use case only through its class (for example UC-08 and UC-11 call UC-09 to finalize a transaction), injected like any other dependency.

## Folder structure

```text
prisma/
  schema.prisma        Prisma schema: the single source of the database structure
  migrations/          generated by `prisma migrate dev`, versioned, never edited by hand
  seed.ts              dummy products and image keys
  seed-images/         the WebP files uploaded to the bucket by `npm run seed:images`
localstack/            init script: queues and bucket for local development
src/
  main.ts              bootstrap: ValidationPipe, helmet, CORS
  app.module.ts        imports the feature modules
  shared/
    domain/            result.ts (Result, ok, err), base domain error types
    infrastructure/
      prisma/          PrismaService and PrismaModule
      config/          typed config read from env vars
      http/            domain error → HTTP response mapping
  <feature>/           products, checkout, transactions, customers, deliveries
    domain/
      entities/        product.ts, transaction.ts
      value-objects/   money.ts, transaction-status.ts
      errors/          product-errors.ts
      ports/           product-repository.ts, payment-gateway.ts
    application/
      use-cases/       get-product-use-case.ts and its spec
    infrastructure/
      http/            products.controller.ts, dto/ (request and response DTOs)
      persistence/     prisma-product-repository.ts, product-mapper.ts
      payment-gateway/ payment-gateway-adapter.ts (checkout only)
      messaging/       sqs-payment-events-consumer.ts (transactions only)
      scheduling/      stock-release-scheduler.ts (transactions only)
      <feature>.module.ts
  health/              health check (infrastructure only)
test/                  e2e tests (`*.e2e-spec.ts`)
```

Each feature owns its domain, application and infrastructure. A feature may import another feature's `domain/` types and use cases; it never imports another feature's `infrastructure/`.

## Use cases

- One use case per file, named after its action with the `-use-case` suffix:

  | ID | File | Class | Trigger |
  |---|---|---|---|
  | UC-01 | `list-products-use-case.ts` | `ListProductsUseCase` | `GET /products` |
  | UC-02 | `get-product-use-case.ts` | `GetProductUseCase` | `GET /products/:id` |
  | UC-03 | `quote-purchase-use-case.ts` | `QuotePurchaseUseCase` | `GET /products/:id/quote` |
  | UC-04 | `get-checkout-config-use-case.ts` | `GetCheckoutConfigUseCase` | `GET /checkout/config` |
  | UC-05 | `register-customer-use-case.ts` | `RegisterCustomerUseCase` | `POST /customers` |
  | UC-06 | `get-customer-use-case.ts` | `GetCustomerUseCase` | `GET /customers/:id` |
  | UC-07 | `create-and-pay-transaction-use-case.ts` | `CreateAndPayTransactionUseCase` | `POST /transactions` |
  | UC-08 | `get-transaction-use-case.ts` | `GetTransactionUseCase` | `GET /transactions/:id` |
  | UC-09 | `finalize-transaction-use-case.ts` | `FinalizeTransactionUseCase` | Called by UC-08 and UC-11 |
  | UC-10 | `get-delivery-use-case.ts` | `GetDeliveryUseCase` | `GET /deliveries/:id`, `GET /transactions/:id/delivery` |
  | UC-11 | `handle-payment-event-use-case.ts` | `HandlePaymentEventUseCase` | SQS message |
  | UC-12 | `release-stock-use-case.ts` | `ReleaseStockUseCase` | Scheduler, every `STOCK_RELEASE_INTERVAL_MS` |

- A use case class has one public method, `execute(input)`, returning `Promise<Result<Output, Error>>`.
- Input and output types are plain objects defined in the same file (`CreateAndPayTransactionInput`, `CreateAndPayTransactionOutput`). They are not the HTTP DTOs: the controller maps the request DTO to the input and the output to the response DTO.
- The use case's JSDoc starts with its UC-xx ID.

## Railway Oriented Programming

- `Result<T, E>` is our own type in `src/shared/domain/result.ts`, with `ok(value)`, `err(error)` and the chaining helpers `map`, `mapErr`, `andThen` and `andThenAsync`. Do not add a library for it.
- Every step that can fail in an expected way returns a `Result`, and the use case chains the steps on the success track. The first failure switches to the failure track and is returned as is:

  ```ts
  async execute(input: CreateAndPayTransactionInput): Promise<Result<CreateAndPayTransactionOutput, CreateAndPayTransactionError>> {
    return andThenAsync(await this.findActiveProduct(input.productId), (product) =>
      andThenAsync(Quantity.create(input.quantity), (quantity) =>
        this.reserveStockAndCreate(product, quantity, input),
      ),
    );
  }
  ```

- Expected failures are domain errors: a discriminated union with a `code` string (`{ code: 'PRODUCT_NOT_FOUND', productId }`, `{ code: 'INSUFFICIENT_STOCK', availableStock }`, `{ code: 'TRANSACTION_ALREADY_FINALIZED' }`). Each use case exports the union of the errors it can return. The full list of codes that reach HTTP is in the API contract.
- Do not throw for expected failures, and do not use `try/catch` for control flow in `domain/` or `application/`. Exceptions are only for bugs and infrastructure failures (database down); a global exception filter turns them into a 500 without leaking details.
- Ports that talk to an external system over the network (`PaymentGateway`) return a `Result`, because a timeout or a rejection is an expected failure. Repository ports return the value or `null` for "not found", and return a `Result` or a boolean for conditional updates that may affect no row.
- Controllers turn a failed `Result` into an HTTP response through the single mapper in `shared/infrastructure/http/` (for example `PRODUCT_NOT_FOUND` → 404, `INSUFFICIENT_STOCK` and `IDEMPOTENCY_KEY_REUSED` → 409, invalid input → 400). Do not map error codes to status codes anywhere else.

## Persistence (Prisma)

- `prisma/schema.prisma` follows [docs/database/README.md](docs/database/README.md). When the schema changes, update `docs/database/schema.dbml` and the README in the same pull request.
- Models are PascalCase singular, fields camelCase. Map them to the snake_case tables and columns with `@@map` and `@map` (`priceInCents Int @map("price_in_cents")`).
- Money is `Int` in cents with the unit in the name (`totalInCents`). Never use `Float` or `Decimal` for money. Keys are `String @id @db.Uuid`, dates are `DateTime @db.Timestamptz`.
- Every schema change goes through a migration made with `prisma migrate dev`. Never edit an applied migration and never use `prisma db push` for changes that are committed.
- Only `infrastructure/persistence/` and `shared/infrastructure/prisma/` import the generated Prisma client. A mapper converts between Prisma records and domain entities in both directions; repositories return domain entities, never Prisma types.
- Atomic operations are one repository method whose adapter uses `prisma.$transaction`. Examples:
  - reserve the stock and create the transaction;
  - finalize a transaction and create its delivery;
  - mark a failed transaction's stock as released and return the units.

  Use cases never receive a Prisma transaction client.
- Never call the payment gateway or any other network service inside a database transaction.
- Stock and status changes are conditional updates, so concurrent requests are safe and repeated syncs are idempotent:
  - Reserve: `updateMany({ where: { id, stock: { gte: quantity } }, data: { stock: { decrement: quantity } } })`, and check `count === 1`.
  - Finalize: `updateMany({ where: { id, status: 'PENDING' }, data: { status } })`, and create the delivery only when `count === 1`.
  - Release: `updateMany({ where: { id, stockReleasedAt: null }, data: { stockReleasedAt } })`, and increment the stock only when `count === 1`.
- Only the stock release job (UC-12) returns stock to a product. Finalizing a failed transaction records its status and nothing else.
- The seed is idempotent (`upsert` by a fixed ID) and creates only dummy products and images. There is no endpoint to create products.

## API and HTTP

- Controllers only: read the request DTO, call one use case, map the result. No business logic, no Prisma, no gateway calls.
- Every request body, query string and header the API reads has a DTO class with `class-validator` decorators, in `<feature>/infrastructure/http/dto/`. Nested objects use `@ValidateNested()` with `@Type()`.
- The global `ValidationPipe` runs with `whitelist: true`, `forbidNonWhitelisted: true` and `transform: true`, so a body that sends an amount field is rejected.
- Validate path IDs with `ParseUUIDPipe`.
- Responses use camelCase and amounts in cents. Never return Prisma records or domain entities directly: map them to a response DTO, annotated for Swagger.
- DTOs never enter `application/` or `domain/`: the controller maps the request DTO to the use case input.
- Payments are idempotent: `POST /transactions` requires an `Idempotency-Key` header. A repeated key with the same body returns the stored transaction with 200 and does not call the gateway; with a different body it returns 409.

## Payment gateway and secrets

- The `PaymentGateway` port is defined in `checkout/domain/ports/` with the operations the use cases need (get acceptance tokens, create payment, get payment status). The transactions feature imports it from there. `PaymentGatewayAdapter` implements it with HTTP calls to the sandbox.
- The gateway's request and response shapes stay in the adapter; it maps them to domain types and maps HTTP and network errors to domain errors.
- The integrity signature (SHA-256 of reference, amount in cents, currency and integrity secret) is computed in the adapter or in a domain service behind a port, never in a controller.
- Keys, secrets, the gateway base URL and the fees come from env vars read by the config module in `shared/infrastructure/config/`, validated at startup. Domain and application code receive values through constructor parameters, never through `process.env`.
- Never log the card token, the private key, the integrity secret, the events secret or full gateway responses. Log transaction IDs and statuses only.

## Code standards

- TypeScript in strict mode. Do not use `any` in new code: use `unknown` and narrow it. Do not use non-null assertions (`!`) unless the value is guaranteed, and say why in a comment.
- Code, identifiers, comments, docs and commit messages are in **English**. Plans may be in Spanish.
- File names are kebab-case:
  - Use cases: `<action>-use-case.ts` (see [Use cases](#use-cases)).
  - Nest files keep Nest's suffixes: `products.controller.ts`, `products.module.ts`.
  - Adapters: `prisma-<entity>-repository.ts`, `payment-gateway-adapter.ts`.
  - Everything else: `<name>.ts` (`product.ts`, `product-mapper.ts`, `product-errors.ts`).
- Classes and interfaces are PascalCase. Port interfaces have no `I` prefix (`ProductRepository`, not `IProductRepository`).
- Use descriptive names and no abbreviations. Put the unit in money and time names: `totalInCents`, `expiresAt`, `pollIntervalMs`.
- Comments explain *why*, not *what*. Do not leave commented-out code, stray `console.log` or TODOs without a UC-xx ID. Use Nest's `Logger` in infrastructure only.
- Format with Prettier (single quotes, trailing commas, 2 spaces) and run `npm run lint` before committing.

## Testing

- Use test-driven development: write the failing test, watch it fail for the right reason, then implement.
- Unit tests are `*.spec.ts`, next to the file they test. E2E tests are `test/*.e2e-spec.ts`.
- What to test and how:
  - Entities and value objects: plain unit tests of every invariant.
  - Use cases: with in-memory fakes of the ports (hand-written classes that implement the port interface). Test the success track and every error code the use case can return. Do not use Nest's testing module and do not touch the database.
  - Mappers: both directions.
  - Prisma repositories: with a mocked `PrismaService`, covering the conditional branches (`count` 0 and 1).
  - Controllers: with the use case mocked, checking the DTO → input mapping and the error → status mapping.
  - E2E: Supertest against the app with a test database. Never call the real gateway: replace the `PaymentGateway` provider with a fake.
- Risks that need a test, with the expected behavior:
  - Two purchases of the last unit at the same time: stock never goes below zero and only one succeeds.
  - Double click on pay (the same `Idempotency-Key` twice, also in parallel): one transaction, and the gateway is called once.
  - A transaction synced twice as `APPROVED` (polling and an SQS event): the status changes once and one delivery is created.
  - A failed or expired payment returns the reserved stock exactly once, even with several instances running the stock release job.
  - The client sends an amount in the body: the request is rejected, and the total is always computed from the product price and the fees.
  - Not enough stock: no transaction is created and the gateway is not called.
  - Non-existent IDs return 404, and a final transaction is never changed or sent to the gateway again.
  - A forged payment event (bad checksum) changes nothing.

## Git workflow

- Branch from `develop` and name the branch `<type>/<short-kebab-description>`, for example `feat/uc-04-create-transaction`. Use one branch per use case.
- Merge into `develop` through a pull request.
- Use [Conventional Commits](https://www.conventionalcommits.org/) with the `backend` scope: `feat(backend): ...`, `test(backend): ...`, `fix(backend): ...`.
- Make one commit per logical step (for example an entity and its tests), and leave tests passing at every commit. The evaluation looks for continuous progress.
- Never commit `.env`, `coverage/`, `dist/` or `node_modules/`.

## Definition of done

A task is done only when:

- [ ] It matches its UC-xx use case and plan, and the plan checkboxes are updated.
- [ ] Business logic is in `domain/` or `application/`, the use case returns a `Result`, and no Prisma or Nest import appears in those layers.
- [ ] `npm run lint`, `npm run build` and `npm run test:cov` pass (≥ 80 %), and `npm run test:e2e` passes when endpoints changed.
- [ ] Schema changes come with a migration and an updated `docs/database/`.
- [ ] The gateway's name does not appear in the repo. The name is left out of this file on purpose: if you know it, run `git grep -i <name>`; if not, ask the user to run it.
- [ ] No secrets or card tokens appear in code, logs or the database.
- [ ] `README.md` is updated when the change affects it: endpoints, env vars, folder structure, coverage results.
- [ ] The change is committed with a conventional message on its own branch, ready for a pull request to `develop`.
