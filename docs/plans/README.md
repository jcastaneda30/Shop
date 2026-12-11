# Work plan

The work is split into two independent tracks, one task per file, done in order:

- [backend/](backend/README.md): NestJS API, 16 tasks.
- [frontend/](frontend/README.md): React SPA, 14 tasks.

The tracks never depend on each other. They meet only through [api-contract.md](api-contract.md): the backend implements it and the frontend mocks it in its tests. Both tracks can run at the same time. [final-delivery.md](final-delivery.md) joins them once both are deployed.

| Source of truth | Path |
|---|---|
| Requirements and evaluation rubric | [../../application_requeriments.md](../../application_requeriments.md) |
| API contract | [api-contract.md](api-contract.md) |
| Backend rules | [../../backend/AGENTS.md](../../backend/AGENTS.md) |
| Frontend rules | [../../frontend/AGENTS.md](../../frontend/AGENTS.md) |
| Data model | [../../backend/docs/database/README.md](../../backend/docs/database/README.md) |

## How to run a task

1. Read the task file, the `AGENTS.md` of its project, and the part of the contract the task names.
2. Create the branch the task names from `develop`.
3. Follow the steps in order. Each step is test-first: write the failing test, watch it fail, implement, watch it pass, commit.
4. Tick the checkboxes in the task file as you go, and commit the ticks with the work.
5. Finish the "Done when" list, then open a pull request to `develop`.

A task never starts until the task before it in its track is merged.

## Checkout flow

```mermaid
flowchart TD
    A[0. Product list<br/>GET /products] --> B[1. Product page<br/>GET /products/:id<br/>gallery, stock, quantity]
    B -- "Pay with credit card" --> C[2. Modal: customer, shipping, card<br/>POST /customers<br/>card validated in the browser]
    C --> D[Card tokenized in the browser<br/>with the payment gateway, public key]
    D --> E[3. Summary in a backdrop<br/>GET /products/:id/quote<br/>GET /checkout/config<br/>terms checkboxes]
    E -- "Pay" --> F[POST /transactions<br/>Idempotency-Key]
    F --> G[Poll GET /transactions/:id<br/>every 3 s, up to 20 times]
    G --> H[4. Final status]
    H --> B2[5. Product page<br/>stock refreshed]

    F -. "reserve stock, then call the gateway" .-> PG[(Payment gateway)]
    PG -. "webhook" .-> Q[API Gateway → SQS]
    Q -. "consumer finalizes" .-> DB[(PostgreSQL)]
    G -. "sync-on-read with the private key" .-> PG
    J[Stock release job<br/>every second] -. "expire stale PENDING,<br/>return stock of failed transactions once" .-> DB
```

Failure branches:
- **No stock** in the quote or in `POST /transactions`: show a message and go back to the product page with the stock refreshed.
- **`DECLINED` or `ERROR`:** show the result. The stock release job returns the reserved units within about a second. A retry starts again at the card form: new token, new transaction, new idempotency key.
- **Polling reaches its limit:** show "processing" with a check-again button. The transaction is never marked as failed by the frontend.
- **Page refresh:**
  - With a transaction in flight, polling resumes.
  - On the summary step, the user goes back to the card form, because the card token lives only in memory.
  - On any other step, the user resumes where they were.

## Global rules

These apply to every task. Each project's `AGENTS.md` has the details.

- Never write the payment gateway company's name anywhere in the repository. Call it "payment gateway".
- Card data never reaches the backend: the browser tokenizes the card and sends only the token. The token is never stored or logged.
- Amounts are calculated only by the backend.
- Every request body, query string and header the API reads is validated by a DTO; every response goes through a response DTO.
- Secrets live in env vars. Only `.env.example` is versioned. Always use the sandbox.
- Jest only, with at least 80 % coverage (lines, branches, functions, statements) in each project. Never lower the threshold.
- Code, comments, docs and commits in English. Conventional Commits with the `backend` or `frontend` scope.
- One branch per task, from `develop`, merged with a pull request.

## Requirements coverage

Every line of the requirements maps to a task.

| Requirement | Task |
|---|---|
| Stock, transactions, customers and deliveries, with correct HTTP methods and status codes | [api-contract.md](api-contract.md); backend 03–10 |
| Transaction in PENDING with a number, gateway call, update with the result, assign the delivery, update the stock | [backend 08](backend/08-create-and-pay-transaction.md), [backend 09](backend/09-get-and-sync-transaction.md), [backend 12](backend/12-stock-release-job.md) |
| Final status from the backend by polling the gateway with the private key; optional webhook | [backend 09](backend/09-get-and-sync-transaction.md), [backend 11](backend/11-payment-events-consumer.md) |
| Product exists and is available before buying and again right before payment | [backend 05](backend/05-quote.md), [backend 08](backend/08-create-and-pay-transaction.md) |
| Amounts calculated in the backend; non-existent IDs; duplicated payments; finalized transactions | [backend 05](backend/05-quote.md), [backend 08](backend/08-create-and-pay-transaction.md), [backend 09](backend/09-get-and-sync-transaction.md) |
| Card tokenized in the frontend; secrets in `.env` | [frontend 05](frontend/05-card-tokenization.md), [backend 01b](backend/01b-database-prisma.md) |
| NestJS, hexagonal architecture, ROP, PostgreSQL, ORM | [backend 01a](backend/01a-docker-compose.md), [backend 01b](backend/01b-database-prisma.md), [backend 02](backend/02-shared-kernel.md) |
| Database seeded with dummy products, no create-product endpoint | [backend 01b](backend/01b-database-prisma.md) |
| Coverage above 80 % with results in the README, both projects | [backend 13](backend/13-quality-and-security.md), [frontend 09](frontend/09-quality-and-responsive.md), [final-delivery.md](final-delivery.md) |
| Backend docs: folder architecture, data model, public Swagger URL | [backend 13](backend/13-quality-and-security.md), [backend 14b](backend/14b-deploy-ecs.md) |
| SPA in React with Redux and Flux; refresh recovery; transaction data stored safely | [frontend 01a](frontend/01a-api-client.md), [frontend 01b](frontend/01b-store-and-router.md), [frontend 08b](frontend/08b-checkout-recovery.md) |
| Product page with stock, description and price; "Pay with credit card" opens a modal | [frontend 03](frontend/03-product-page.md), [frontend 04](frontend/04-checkout-modal.md) |
| Card validation with VISA and MasterCard logos, fake card data; delivery info | [frontend 04](frontend/04-checkout-modal.md) |
| Summary with product amount, base fee and delivery fee and a pay button, in a backdrop | [frontend 06](frontend/06-summary-backdrop.md) |
| Show the result and go back to the product page with the stock updated | [frontend 08a](frontend/08a-transaction-result.md) |
| Mobile first down to iPhone SE, fits UI boundaries, fast images, flexbox or grid, shadcn/ui | [frontend 02](frontend/02-product-list.md), [frontend 03](frontend/03-product-page.md), [frontend 09](frontend/09-quality-and-responsive.md) |
| Frontend docs: Redux store structure, coverage results | [frontend 01b](frontend/01b-store-and-router.md), [frontend 09](frontend/09-quality-and-responsive.md) |
| Sandbox only; sandbox URL and keys from env vars | [backend 01b](backend/01b-database-prisma.md), [backend 06](backend/06-checkout-config.md) |
| App and API deployed and connected; IaC as a plus | [backend 14a](backend/14a-docker-image.md), [backend 14b](backend/14b-deploy-ecs.md), [frontend 10a](frontend/10a-cdk-stack.md), [frontend 10b](frontend/10b-deploy.md) |
| Gateway name never in the repo; branches, PRs, continuous commits; AI mentioned in the README | Every task's "Done when"; [final-delivery.md](final-delivery.md) |
| Bonus: OWASP, HTTPS and security headers; responsive across browsers; clean code; hexagonal; ROP | [backend 02](backend/02-shared-kernel.md), [backend 13](backend/13-quality-and-security.md), [backend 14a](backend/14a-docker-image.md), [backend 14b](backend/14b-deploy-ecs.md), [frontend 09](frontend/09-quality-and-responsive.md), [frontend 10a](frontend/10a-cdk-stack.md), [frontend 10b](frontend/10b-deploy.md) |
