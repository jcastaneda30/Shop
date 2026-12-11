# Backend work plan

Sixteen tasks, done in order. Each one is a branch from `develop` and a pull request back to it. Rules: [../../../backend/AGENTS.md](../../../backend/AGENTS.md). Contract: [../api-contract.md](../api-contract.md).

| # | Task | Use cases | Branch | Depends on |
|---|---|---|---|---|
| 01a | [Docker Compose](01a-docker-compose.md) | — | `chore/be-docker-compose` | — |
| 01b | [Database with Prisma](01b-database-prisma.md) | — | `feat/be-prisma-database` | 01a |
| 02 | [Shared kernel](02-shared-kernel.md) | — | `feat/be-shared-kernel` | 01b |
| 03 | [List products](03-list-products.md) | UC-01 | `feat/uc-01-list-products` | 02 |
| 04 | [Get product](04-get-product.md) | UC-02 | `feat/uc-02-get-product` | 03 |
| 05 | [Quote](05-quote.md) | UC-03 | `feat/uc-03-quote` | 04 |
| 06 | [Checkout config](06-checkout-config.md) | UC-04 | `feat/uc-04-checkout-config` | 02 |
| 07 | [Customers](07-customers.md) | UC-05, UC-06 | `feat/uc-05-customers` | 02 |
| 08 | [Create and pay transaction](08-create-and-pay-transaction.md) | UC-07 | `feat/uc-07-create-and-pay-transaction` | 05, 06, 07 |
| 09 | [Get and sync transaction](09-get-and-sync-transaction.md) | UC-08, UC-09 | `feat/uc-08-get-and-sync-transaction` | 08 |
| 10 | [Deliveries](10-deliveries.md) | UC-10 | `feat/uc-10-deliveries` | 09 |
| 11 | [Payment events consumer](11-payment-events-consumer.md) | UC-11 | `feat/uc-11-payment-events-consumer` | 09 |
| 12 | [Stock release job](12-stock-release-job.md) | UC-12 | `feat/uc-12-stock-release-job` | 09 |
| 13 | [Quality and security](13-quality-and-security.md) | — | `chore/be-quality-and-security` | 12 |
| 14a | [Docker image](14a-docker-image.md) | — | `chore/be-docker-image` | 13 |
| 14b | [Deploy on ECS](14b-deploy-ecs.md) | — | `chore/be-deploy-ecs` | 14a |

Tasks 06 and 07 only depend on 02, so they can be done before 03–05 if needed. The table order is the recommended one.

## Use cases

| ID | Use case | File | Endpoint or trigger |
|---|---|---|---|
| UC-01 | List products | `list-products-use-case.ts` | `GET /products` |
| UC-02 | Get product | `get-product-use-case.ts` | `GET /products/:id` |
| UC-03 | Quote | `quote-purchase-use-case.ts` | `GET /products/:id/quote` |
| UC-04 | Checkout config | `get-checkout-config-use-case.ts` | `GET /checkout/config` |
| UC-05 | Register customer | `register-customer-use-case.ts` | `POST /customers` |
| UC-06 | Get customer | `get-customer-use-case.ts` | `GET /customers/:id` |
| UC-07 | Create and pay transaction | `create-and-pay-transaction-use-case.ts` | `POST /transactions` |
| UC-08 | Get transaction (sync-on-read) | `get-transaction-use-case.ts` | `GET /transactions/:id` |
| UC-09 | Finalize transaction | `finalize-transaction-use-case.ts` | Called by UC-08 and UC-11 |
| UC-10 | Get delivery | `get-delivery-use-case.ts` | `GET /deliveries/:id`, `GET /transactions/:id/delivery` |
| UC-11 | Handle payment event | `handle-payment-event-use-case.ts` | SQS message |
| UC-12 | Release stock | `release-stock-use-case.ts` | Job every `STOCK_RELEASE_INTERVAL_MS` |

## Every task file has

1. Goal, use cases, requirements covered, branch, depends on.
2. Contract: the part of [../api-contract.md](../api-contract.md) it implements.
3. Files.
4. Steps, test-first, as checkboxes.
5. Risk tests.
6. Verification and commit.
7. Done when.

The "Done when" list of every task includes the [Definition of done in AGENTS.md](../../../backend/AGENTS.md#definition-of-done).
