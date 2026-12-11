# Shop: credit card checkout

A store where a customer picks a product, pays it by credit card through an external **payment gateway** (sandbox only) and gets it delivered. The app follows the 5-step business process of the test: **product page → credit card and delivery info → summary → final status → product page** with the stock updated.

| | Link |
|---|---|
| App | <https://shop.jaider.dev> |
| API | <https://api.shop.jaider.dev> (health: [`/health`](https://api.shop.jaider.dev/health)) |
| Swagger (OpenAPI) | <https://api.shop.jaider.dev/docs> · JSON: <https://api.shop.jaider.dev/docs-json> |

Sandbox test cards (any future expiry date, any 3-digit CVC, any holder name):

| Card | Result |
|---|---|
| `4242 4242 4242 4242` | `APPROVED` |
| `4111 1111 1111 1111` | `DECLINED` |

## Contents

- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Backend](#backend)
- [Frontend](#frontend)
- [Data model](#data-model)
- [API](#api)
- [Security](#security)
- [Test coverage](#test-coverage)
- [Deployment and CI](#deployment-and-ci)
- [Running locally](#running-locally)
- [Requirements checklist](#requirements-checklist)
- [AI assistance](#ai-assistance)

## How it works

```mermaid
flowchart TD
    A[0. Product list<br/>GET /products] --> B[1. Product page<br/>GET /products/:id<br/>gallery, stock, quantity]
    B -- "Pay with credit card" --> C[2. Modal: customer, delivery, card<br/>POST /customers<br/>card validated in the browser]
    C --> D[Card tokenized in the browser<br/>directly with the payment gateway]
    D --> E[3. Summary in a backdrop<br/>GET /products/:id/quote<br/>GET /checkout/config<br/>acceptance checkboxes]
    E -- "Pay" --> F[POST /transactions<br/>Idempotency-Key]
    F --> G[Poll GET /transactions/:id<br/>every 3 s, up to 20 times]
    G --> H[4. Final status]
    H --> B2[5. Product page<br/>stock refreshed]

    F -. "reserve stock, create PENDING,<br/>then call the gateway" .-> PG[(Payment gateway)]
    PG -. "event (webhook)" .-> Q[API Gateway → SQS]
    Q -. "consumer verifies and finalizes" .-> DB[(PostgreSQL)]
    G -. "sync on read with the private key" .-> PG
    J[Stock release job<br/>every minute] -. "expire stale PENDING,<br/>return the stock of failed payments once" .-> DB
```

When the customer pays:
1. The backend checks the product and the stock again, **reserves the units** and creates the transaction in `PENDING` with its reference (the transaction number).
2. It calls the payment gateway with the card token, the acceptance tokens, the amount it computed itself and an integrity signature.
3. The final status (`APPROVED`, `DECLINED`, `VOIDED` or `ERROR`) reaches the backend by two redundant paths: the frontend polls `GET /transactions/:id`, which asks the gateway, and the gateway's event arrives through SQS. Both end in one use case that applies the final status **exactly once** (a conditional update on `status = 'PENDING'`).
4. `APPROVED` creates the **delivery** in the same database transaction. For a failed payment, the stock release job returns the reserved units to the product, also exactly once.
5. The frontend shows the result and goes back to the product page with the stock read again.

Neither path trusts the status it is told: a gateway event only triggers a sync, and the backend always asks the gateway for the real status.

## Architecture

```mermaid
flowchart LR
    user([Customer browser])
    gw([Payment gateway<br/>sandbox])

    subgraph cf [Cloudflare DNS · jaider.dev · DNS only]
        dnsApp[shop.jaider.dev<br/>CNAME]
        dnsApi[api.shop.jaider.dev<br/>CNAME]
    end

    subgraph aws [AWS us-east-1]
        acm[ACM certificate<br/>shop + api.shop]

        subgraph fe [ShopFrontendStack]
            cfApp[CloudFront<br/>TLS 1.2+, HTTP/2 and 3<br/>security headers, CSP]
            s3App[(S3 bucket<br/>SPA build, private)]
        end

        subgraph be [ShopBackendStack]
            apigw[API Gateway HTTP API<br/>custom domain, throttling]
            sqs[[SQS payment-events]]
            dlq[[SQS DLQ<br/>after 5 receives]]
            subgraph vpc [VPC · 2 AZs · no NAT]
                link[VPC Link]
                ecs[ECS Fargate task<br/>migrate container → NestJS API :3000]
                rds[(RDS PostgreSQL 17<br/>isolated subnets, TLS)]
            end
            map[Cloud Map<br/>shop.internal]
            sm[Secrets Manager<br/>DB credentials, gateway keys]
            cfImg[CloudFront images]
            s3Img[(S3 product images<br/>WebP, private)]
            logs[CloudWatch Logs]
        end
    end

    user -->|HTTPS| dnsApp --> cfApp --> s3App
    user -->|HTTPS| dnsApi --> apigw
    user -->|HTTPS images| cfImg --> s3Img
    user -->|card tokenization| gw
    gw -->|POST /payment-events| apigw
    apigw -->|POST /payment-events| sqs
    sqs -.-> dlq
    apigw -->|everything else| link --> map --> ecs
    ecs --> rds
    ecs -->|poll messages| sqs
    ecs -->|payments, status| gw
    sm -.->|injected at start| ecs
    ecs -.-> logs
    acm -.-> cfApp
    acm -.-> apigw
```

- **Cloudflare** only holds the DNS of `jaider.dev`. Both records are **DNS only** (grey cloud), so TLS ends at AWS with the ACM certificate.
- **Frontend:** the SPA build lives in a private S3 bucket behind CloudFront (Origin Access Control). Hashed assets are cached for a year; `index.html` is never cached and is invalidated on each deploy. CloudFront adds HSTS, CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`.
- **API:** one HTTP API on `api.shop.jaider.dev`. `POST /payment-events` goes **straight to SQS** (no Lambda, no backend involved), so a gateway event is never lost while the backend restarts. Every other route goes through a VPC Link to the Fargate service, found through Cloud Map.
- **Backend:** one Fargate task. Each new task first runs `prisma migrate deploy` in a `migrate` container; the API container starts only if it succeeds, and the ECS circuit breaker rolls back a failed deployment. Secrets come from Secrets Manager at start, never from the image or the code.
- **Database:** RDS PostgreSQL 17 in isolated subnets (no Internet route). Connections use TLS with the RDS CA verified.
- **Images:** product images (WebP, 800 × 800, about 40 KB) are served from their own CloudFront distribution with a one-year immutable cache.
- **No NAT gateway** (about 33 USD/month saved): tasks run in public subnets with a public IP for outbound calls, and their security group only accepts the VPC Link on port 3000.

Infrastructure as code: [infra/README.md](infra/README.md).

## Repository layout

```text
backend/    NestJS API (hexagonal architecture, ROP), Prisma, Jest          → backend/README.md
frontend/   React SPA (Redux, Flux), Vite, Tailwind, shadcn/ui, Jest        → frontend/README.md
infra/      AWS CDK app: ShopBackendStack and ShopFrontendStack             → infra/README.md
docs/
  plans/        work plan, API contract shared by both projects
  superpowers/  design specs and implementation plans of later features
.github/workflows/ci.yml   tests on every pull request, deploy from main
```

## Backend

TypeScript, NestJS 12, PostgreSQL with Prisma 7, Jest.

- **Hexagonal architecture (Ports & Adapters).** Each feature (`products`, `checkout`, `customers`, `transactions`, `deliveries`) has `domain/` (entities, value objects, ports), `application/` (use cases) and `infrastructure/` (controllers, DTOs, Prisma repositories, the gateway adapter, the SQS consumer, the scheduler). Dependencies point inward only: domain and application code never import Nest, Prisma or HTTP.
- **Railway Oriented Programming.** Every use case returns a `Result` and chains its steps with `andThen`/`map`; the first failure switches to the failure track. Expected failures are typed error codes, never exceptions. One mapper turns each code into an HTTP status.
- **Real-life validations:** the product exists and is active; stock is checked in the quote and reserved atomically before calling the gateway; amounts and fees are computed only by the backend (a body with an amount is rejected); non-existent IDs return 404; a repeated `Idempotency-Key` replays the same transaction and never pays twice; a final transaction never changes or reaches the gateway again.

Details, folder structure and coverage: [backend/README.md](backend/README.md).

## Frontend

TypeScript, React 19, Vite, Tailwind CSS 4, shadcn/ui, Redux Toolkit, Jest + Testing Library.

- **Mobile first**, down to iPhone SE size, with flexbox and grid.
- **Flux with Redux:** components dispatch actions, thunks hold the side effects, reducers are pure.
- **Resilient:** the checkout progress is persisted to `localStorage` from a whitelist, so a refresh resumes where the customer was, including polling a payment in flight. Card data and the card token are never persisted.
- **Card form:** Luhn, expiry and CVC validation, with VISA and MasterCard detection and logos. The card is tokenized in the browser; the raw number never reaches the backend.
- **Summary** in a backdrop with the product amount, the base fee and the delivery fee, all computed by the backend.

Details, folder structure, store tree and coverage: [frontend/README.md](frontend/README.md).

## Data model

```mermaid
erDiagram
    customer ||--o{ transaction : makes
    product ||--o{ product_image : has
    product ||--o{ transaction : "is bought in"
    transaction ||--o| delivery : generates

    customer {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar phone
    }
    product {
        uuid id PK
        varchar name
        text description
        int price_in_cents
        int stock
        bool is_active
    }
    product_image {
        uuid id PK
        uuid product_id FK
        varchar object_key
        varchar alt_text
        smallint position
    }
    transaction {
        uuid id PK
        varchar reference UK
        uuid customer_id FK
        uuid product_id FK
        uuid idempotency_key UK
        int quantity
        int total_in_cents
        transaction_status status
        varchar external_payment_id UK
        timestamptz expires_at
        timestamptz stock_released_at
    }
    delivery {
        uuid id PK
        uuid transaction_id FK, UK
        delivery_status status
        timestamptz shipped_at
    }
```

- Money is an integer in cents (`COP`); keys are UUIDs; dates are `timestamptz`.
- A transaction keeps a snapshot of the shipping address and every amount (unit price, product amount, base fee, delivery fee, total), so later price changes never alter it.
- The database is seeded with 20 dummy products and their images. There is no endpoint to create products.

Every column, enum and business rule: [backend/docs/database/README.md](backend/docs/database/README.md) (source: [schema.dbml](backend/docs/database/schema.dbml)).

## API

| Method and path | Purpose | Success |
|---|---|---|
| `GET /products?page&search` | List active products, 15 per page | 200 |
| `GET /products/:id` | Product with description, price, stock and images | 200 |
| `GET /products/:id/quote?quantity` | Amounts for a quantity: product amount, base fee, delivery fee, total; checks the stock | 200 |
| `GET /checkout/config` | Gateway public key, tokenization key, fees and acceptance documents | 200 |
| `POST /customers` | Register a guest customer (an existing email is updated) | 201 / 200 |
| `GET /customers/:id` | Customer with masked email and phone | 200 |
| `POST /transactions` | Create the transaction and pay it (`Idempotency-Key` header required) | 201 / 200 replay |
| `GET /transactions/:id` | Transaction, synced with the gateway while `PENDING` | 200 |
| `GET /transactions/:id/delivery` | Delivery of an approved transaction | 200 |
| `GET /deliveries/:id` | Delivery by ID | 200 |
| `GET /health` | Health check | 200 |

Every error has the body `{ statusCode, code, message, details? }`. Request and response schemas and the error codes of each route are in [Swagger](https://api.shop.jaider.dev/docs).

## Security

- **Card data never reaches the backend.** The browser tokenizes the card with the gateway's public key; the API receives only the single-use token, which is never stored or logged. See [frontend/docs/card-data-security.md](frontend/docs/card-data-security.md).
- **Secrets** live in AWS Secrets Manager and are injected into the task at start. Only `.env.example` files with placeholders are in the repository.
- **Amounts** are computed only by the backend; the integrity signature is built server-side.
- **Gateway events** are verified with their checksum (SHA-256, constant-time compare) and never trusted: the backend asks the gateway for the real status.
- **HTTPS everywhere** (TLS 1.2+), HSTS and security headers on the app (CloudFront) and the API (Helmet). Strict CSP on both. API throttling at API Gateway.
- **Personal data:** customer email and phone are masked in every response.
- **Least privilege:** CI deploys through GitHub OIDC with a role limited to this repository's `production` environment; no AWS keys are stored in GitHub.

## Test coverage

Unit tests with Jest in both projects, with a global threshold of 80 % that fails the build below it.

| Project | Statements | Branches | Functions | Lines | Tests |
|---|---|---|---|---|---|
| Backend | 95.58 % | 86.84 % | 93.28 % | 96.08 % | 308 |
| Frontend | 98.46 % | 95.14 % | 99.09 % | 99.07 % | 431 |

Run on 2026-12-10 with `npm run test:cov` in each project. The backend also has end-to-end tests (`npm run test:e2e`) against a real PostgreSQL and LocalStack, with the gateway replaced by a fake.

## Deployment and CI

GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs lint, unit tests and builds of the three projects, plus a CDK synth, on every pull request and push to `develop` and `main`. A push to `main` then deploys with AWS CDK:

1. `deploy-backend`: builds the Docker images, deploys `ShopBackendStack` and smoke-tests `/health`.
2. `deploy-frontend`: builds the SPA against the deployed API, deploys `ShopFrontendStack` and checks the page loads.

AWS credentials come from GitHub OIDC; nothing is deployed from a laptop. Setup and one-time steps: [infra/README.md](infra/README.md).

Work happened on feature branches merged into `develop` through pull requests, and `develop` reached `main` through release branches.

## Running locally

Requires Node.js 26 and Docker.

```bash
# backend: PostgreSQL and LocalStack, then the API on :3000
cd backend
docker compose up -d
cp .env.example .env          # set the payment gateway sandbox keys
npm ci
npx prisma migrate dev
npx prisma db seed
npm run seed:images
npm run start:dev

# frontend on :5173
cd ../frontend
cp .env.example .env          # set the payment gateway sandbox URL
npm ci
npm run dev
```

## Requirements checklist

| Requirement | Where |
|---|---|
| SPA in React with Redux, Flux | [frontend](frontend/README.md#state-management) |
| Product page with description, price and stock | `ProductPage`, `GET /products/:id` |
| "Pay with credit card" opens a modal with card and delivery data | `CheckoutModal` |
| Card validation with VISA and MasterCard detection and logos | `lib/cardValidation.ts`, `CardBrandLogo` |
| Summary with product amount, base fee and delivery fee in a backdrop | `SummaryBackdrop`, `GET /products/:id/quote` |
| Transaction created in `PENDING`, paid through the gateway, updated with its result | `CreateAndPayTransactionUseCase`, `FinalizeTransactionUseCase` |
| Delivery assigned and stock updated | `FinalizeTransactionUseCase`, `ReleaseStockUseCase` |
| Final status, then back to the product page with the stock updated | `TransactionResult` |
| Progress recovered after a refresh | [frontend](frontend/README.md#what-is-persisted) |
| Mobile first, responsive, inside UI boundaries | Tailwind, flexbox and grid |
| Stock, transactions, customers and deliveries in the API | [API](#api) |
| Business logic outside controllers: hexagonal architecture | [backend](backend/README.md#folder-structure) |
| ROP in the use cases | `shared/domain/result.ts` and every use case |
| PostgreSQL, data model in the README | [Data model](#data-model) |
| Database seeded with dummy products | `backend/prisma/seed.ts` |
| Unit tests above 80 %, results in the README | [Test coverage](#test-coverage) |
| Swagger URL public | <https://api.shop.jaider.dev/docs> |
| Deployed on AWS, app connected to the API | [Architecture](#architecture) |
| HTTPS and security headers | [Security](#security) |
| Infrastructure as code | [infra](infra/README.md) |

## AI assistance

This project was built with an AI coding assistant, **Claude Code**, used from the terminal and the editor as a pair programmer. The author set the requirements, made the decisions and reviewed every change. The assistant was used to:

- turn the requirements into a design and a step-by-step plan per feature (in `docs/plans/` and `docs/superpowers/`);
- implement each step with test-driven development: write the failing test, then the code;
- review the code for bugs, security issues and missing tests before each pull request;
- write the AWS CDK infrastructure and the CI pipeline, and debug the first deploys from their logs;
- write the documentation.
