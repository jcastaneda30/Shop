# Backend

REST API for the Shop checkout: products, stock, customers, transactions and deliveries.

- **Stack:** TypeScript, NestJS 12, PostgreSQL with Prisma, Jest
- **Architecture:** Hexagonal (Ports & Adapters) with Railway Oriented Programming for use cases
- **Live:** API <https://api.shop.jaider.dev>, Swagger <https://api.shop.jaider.dev/docs>

## Contents

- [Folder structure](#folder-structure)
- [Getting started](#getting-started)
- [Payment events](#payment-events)
- [Stock release job](#stock-release-job)
- [Docker images](#docker-images)
- [API](#api)
- [Scripts](#scripts)
- [Test coverage](#test-coverage)
- [Data model](#data-model)
- [Deployment](#deployment)

## Folder structure

Each feature owns its three layers. Dependencies point inward only: `infrastructure → application → domain`. Domain and application code is plain TypeScript, with no Nest, Prisma or HTTP imports.

```text
src/
  main.ts                 bootstrap
  configure-app.ts        Helmet, CORS, ValidationPipe, exception filter, Swagger
  app.module.ts           imports the feature modules
  shared/
    domain/               result.ts (Result, ok, err, map, andThen...), shared value objects and ports
    infrastructure/
      config/             typed config from env vars, validated at startup
      http/               error code → HTTP status map, exception filter, Idempotency-Key pipe, Swagger
      prisma/             PrismaService and PrismaModule
      clock/, ids/        adapters of the Clock and IdGenerator ports
  products/               UC-01 list, UC-02 get, UC-03 quote
  checkout/               UC-04 checkout config; the PaymentGateway port and its HTTP adapter
  customers/              UC-05 register, UC-06 get
  transactions/           UC-07 create and pay, UC-08 get (sync on read), UC-09 finalize,
                          UC-11 handle payment event, UC-12 release stock
  deliveries/             UC-10 get delivery
  health/                 GET /health
  generated/prisma/       generated Prisma client (not versioned)

<feature>/
  domain/
    entities/             entities that enforce their own invariants
    value-objects/        money, quantity, transaction status...
    errors/               typed error codes of the failure track
    ports/                repository and service interfaces
  application/
    use-cases/            one use case per file, returns Result<Output, Error>
  infrastructure/
    http/                 controller and request/response DTOs (class-validator, Swagger)
    persistence/          Prisma repository and mapper
    payment-gateway/      gateway adapter (checkout)
    messaging/            SQS consumer and event checksum verifier (transactions)
    scheduling/           stock release scheduler (transactions)
    <feature>.module.ts   wires the ports to their adapters

prisma/
  schema.prisma           database schema
  migrations/             versioned migrations
  seed.ts, seed-data.ts   20 dummy products (idempotent upsert)
  seed-images/            product images (WebP), credits in docs/seed-image-credits.md
test/                     end-to-end tests (Supertest, real PostgreSQL, fake gateway)
docs/database/            data model: diagram, tables, enums, business rules
```

The use cases are listed with their triggers in [AGENTS.md](AGENTS.md#use-cases).

## Requirements

- Node.js 26 (npm 11)

## Local services

`docker compose up -d` starts:

| Service | Host port | Contents |
|---|---|---|
| PostgreSQL 17 | 5433 | Databases `shop` (development) and `shop_test` (e2e tests). User and password `shop` |
| LocalStack (SQS, S3) | 4566 | Queues `payment-events` and `payment-events-dlq`, bucket `product-images` |

PostgreSQL uses host port 5433 so it does not clash with a PostgreSQL installed on the machine. `docker compose ps` shows both services as healthy once they are ready.

## Getting started

```bash
docker compose up -d
cp .env.example .env        # then set the sandbox keys of the payment gateway
npm ci                      # also generates the Prisma client
npx prisma migrate dev      # applies the migrations
npx prisma db seed          # 20 dummy products; safe to run again
npm run seed:images         # uploads prisma/seed-images to the bucket
npm run start:dev
```

The app refuses to start when an env var is missing or invalid, and lists every problem at once. The payment gateway URL must be the sandbox.

The API listens on `PORT` (default `3000`). `GET /health` returns `{ "status": "ok" }`.

## Payment events

The final status of a payment reaches the backend in two ways:
- the frontend polls `GET /transactions/:id`, which syncs with the gateway on read;
- the gateway's events, read from the `payment-events` SQS queue.

The queue consumer starts only when `PAYMENT_EVENTS_QUEUE_URL` is set. For each message it:
1. checks the event's checksum with `PAYMENT_GATEWAY_EVENTS_SECRET`;
2. asks the gateway for the real status;
3. finalizes the transaction.

Handled and invalid messages are deleted. A message that fails for another reason, such as the gateway not answering, stays in the queue and is retried. After 5 receives, SQS moves it to `payment-events-dlq`.

## Stock release job

Creating a transaction reserves its units. A job inside the backend runs every `STOCK_RELEASE_INTERVAL_MS` (1000 ms locally, 60 000 ms in AWS) and does two things:
1. **Expires** `PENDING` transactions past `expires_at` (`TRANSACTION_TTL_MINUTES`, default 15) as `ERROR`. A transaction whose gateway call timed out may still have a payment at the gateway, so it gets one more TTL first, and is then logged as a warning.
2. **Releases** the stock of every `DECLINED`, `VOIDED` or `ERROR` transaction.

Each release is a conditional update on `stock_released_at`, so the units go back exactly once, even with several instances running the job. Runs never overlap, and a failed run is logged without stopping the next ones.

Finalizing a failed payment does not touch the stock: the job returns it on its next run. So the product's stock can lag up to about one interval behind a failure.

## Docker images

One `Dockerfile` (multi-stage, `node:26-alpine`) builds three images. Both run as the unprivileged `node` user and hold no `.env` or secrets: every variable is passed at runtime (in AWS, from Secrets Manager through the ECS task definition).

| Image | Build | What it does |
|---|---|---|
| API | `docker build -t shop-backend .` | Runs `node dist/main.js`. Holds only `dist/` and the production dependencies, without the Prisma CLI |
| Migrations | `docker build --target migrate -t shop-backend-migrate .` | Runs `prisma migrate deploy` and exits. In AWS it runs before the API in every new task |
| Seed | `docker build --target seed -t shop-backend-seed .` | Loads the dummy products and exits. Run once by hand (in AWS, the `SeedCommand` stack output) |

The API does not migrate on start, so its database user needs no permission to change the schema, and a failed migration stops the deploy instead of restarting the API in a loop.

Run both locally against the Compose services (from inside a container, the host is `host.docker.internal`):

```bash
DB=postgresql://shop:shop@host.docker.internal:5433/shop

docker run --rm -e DATABASE_URL=$DB shop-backend-migrate

docker run --rm -p 3000:3000 --env-file .env \
  -e DATABASE_URL=$DB \
  -e AWS_ENDPOINT_URL=http://host.docker.internal:4566 \
  -e PAYMENT_EVENTS_QUEUE_URL=http://host.docker.internal:4566/000000000000/payment-events \
  shop-backend

curl localhost:3000/health   # { "status": "ok" }
```

## API

The OpenAPI (Swagger) docs list every endpoint, its request and response shapes, the `Idempotency-Key` header of `POST /transactions` and the error codes of each route. They are public on purpose.

| | Swagger UI | OpenAPI JSON |
|---|---|---|
| Local | <http://localhost:3000/docs> | <http://localhost:3000/docs-json> |
| Public | <https://api.shop.jaider.dev/docs> | <https://api.shop.jaider.dev/docs-json> |

The shared contract with the frontend is [../docs/plans/api-contract.md](../docs/plans/api-contract.md).

## Scripts

| Script | Description |
|---|---|
| `npm run start:dev` | Start in watch mode |
| `npm run build` | Compile to `dist/` |
| `npm run start:prod` | Run the compiled app |
| `npm run lint` | ESLint + Prettier |
| `npm test` | Unit tests (`src/**/*.spec.ts`) |
| `npm run test:cov` | Unit tests with coverage; fails below 80 % (lines, branches, functions, statements) |
| `npm run test:e2e` | End-to-end tests (`test/**/*.e2e-spec.ts`) against the `shop_test` database (`TEST_DATABASE_URL`), migrated and seeded before the run. The payment events test needs LocalStack |

> NestJS 12 ships as ES modules only, while this project compiles to CommonJS. Node loads them through `require(esm)`, and Jest does the same only when Node runs with `--experimental-vm-modules`, so the test scripts start Jest through `node` with that flag. Use the npm scripts instead of calling `jest` directly.

## Test coverage

`npm run test:cov`, 2026-12-10. The build fails below 80 % on any of the four metrics.

| Statements | Branches | Functions | Lines | Suites | Tests |
|---|---|---|---|---|---|
| 95.58 % | 86.84 % | 93.28 % | 96.08 % | 52 | 308 |

What the unit tests cover:
- **Entities and value objects:** every invariant.
- **Use cases:** with in-memory fakes of the ports, the success track and every error code.
- **Repositories:** with a mocked Prisma, including the conditional updates that affect no row (stock reserved by someone else, transaction already final, stock already released).
- **Controllers:** request DTO → use case input and error code → HTTP status.
- **Risks** (unit or end-to-end): the last unit bought twice at once, a double click on pay, a transaction synced twice, the stock of a failed payment returned twice, an amount sent in the body, a forged payment event.

The end-to-end tests (`npm run test:e2e`) run the whole API against PostgreSQL and LocalStack, with the payment gateway replaced by a fake.

## Data model

PostgreSQL schema, managed with Prisma (`prisma/schema.prisma`, migrations in `prisma/migrations/`), with the tables `customer`, `product`, `product_image`, `transaction` and `delivery`. Stock is reserved when a transaction is created and returned by the stock release job if the payment fails or expires.

- Diagram, tables, enums and business rules: [docs/database/README.md](docs/database/README.md)
- Schema source ([dbdiagram.io](https://dbdiagram.io)): [docs/database/schema.dbml](docs/database/schema.dbml)

## Deployment

AWS: ECS Fargate behind API Gateway, RDS PostgreSQL, SQS for the payment events, CloudFront and S3 for the images, all defined with AWS CDK and deployed by GitHub Actions from `main`. See [../infra/README.md](../infra/README.md) and the architecture diagram in the [root README](../README.md#architecture).
