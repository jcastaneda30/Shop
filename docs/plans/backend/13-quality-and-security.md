# Backend 13 — Quality, security and documentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden and document the API before it is deployed:
- rate limiting;
- Swagger;
- a full pass over the risk tests;
- coverage results, folder architecture and data model in the README.

**Use cases:** none.

**Requirements covered:**
- "Unit tests are mandatory: more than 80% coverage (add the results in README.md and create them with Jest)."
- "Documentation: Folder Architecture, DB Schema / Data model, Postman Collection or Public Swagger URL."
- Bonus: "OWASP alignment", "Clean code", "Hexagonal Architecture with Ports & Adapters", "Railway Oriented Programming".

**Branch:** `chore/be-quality-and-security` · **Depends on:** [12](12-stock-release-job.md).

## Contract

Every endpoint. Swagger must show the same shapes as [../api-contract.md](../api-contract.md), including the `429 RATE_LIMITED` error.

## Files

- Modify: `src/main.ts`, `src/app.module.ts`, `package.json` (`@nestjs/throttler`, `@nestjs/swagger`)
- Modify: every response DTO (add `@ApiProperty` where missing) and every controller (`@ApiTags`, `@ApiResponse` per status)
- Create: `test/contract.e2e-spec.ts`
- Modify: `backend/README.md`, `backend/AGENTS.md` (stack list)

## Steps

- [ ] **Step 1: Rate limiting**

  `ThrottlerModule` as a global guard:
  - 100 requests per minute per IP for reads;
  - 10 per minute for `POST /customers` and `POST /transactions`, using `@Throttle` on those routes.

  Behind CloudFront and the ALB, the client IP comes from `X-Forwarded-For`: set `app.set('trust proxy', 1)`.

  E2E: the 11th `POST /transactions` in a minute returns 429 `RATE_LIMITED`.

- [x] **Step 2: Swagger**

  - `SwaggerModule` at `/docs`, with the JSON at `/docs-json`.
  - Document the `Idempotency-Key` header and every error code per route.
  - `/docs` stays public in production, because the requirements ask for a public Swagger URL.
  - Helmet's CSP must allow the Swagger UI on `/docs` only.

  Done: no CSP change was needed, because the Swagger UI loads without inline scripts. The docs do not list `429 RATE_LIMITED`: rate limiting is handled by API Gateway throttling, not by the backend.

- [ ] **Step 3: Contract test**

  `test/contract.e2e-spec.ts` calls every endpoint once and checks the response keys and types against the contract examples. This catches a DTO that drifted from the contract.

- [ ] **Step 4: Risk test pass**

  Confirm that a test exists, and passes, for each risk in `backend/AGENTS.md` and in every task's "Risk tests". Add any test that is missing. List them in the PR description with their file names.

- [ ] **Step 5: Architecture check**

  Add an ESLint `no-restricted-imports` rule for `src/**/domain/**` and `src/**/application/**` that forbids `@nestjs/*`, `@prisma/*`, `@aws-sdk/*`, and any `infrastructure` path. Run `npm run lint`. Expected: PASS. A violation must fail lint.

- [ ] **Step 6: Coverage**

  Run: `npm run test:cov`. Expected: ≥ 80 % in all four metrics. Raise it where it is low with real tests, never by excluding code.

- [ ] **Step 7: README**

  `backend/README.md` sections:
  - Overview and stack.
  - Getting started: Docker Compose, env, migrate, seed, images.
  - Scripts.
  - **Architecture:**
    - the layer diagram;
    - the folder tree from `AGENTS.md`;
    - the ports and adapters list (driving: HTTP controllers, SQS consumer, scheduler; driven: Prisma repositories, payment gateway, image URL builder, clock);
    - how ROP is used, with one short example.
  - **Checkout flow:** the order of operations from [08](08-create-and-pay-transaction.md), the stock release job, events.
  - **Data model:** link to `docs/database/README.md`.
  - **API:** endpoint table, link to Swagger (local URL now, the public URL in [14b](14b-deploy-ecs.md)).
  - **Validation and error handling:** the requirements table from the contract.
  - **Test coverage:** the summary table from `npm run test:cov` and the date it was run.

- [ ] **Step 8: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commits:
  - `feat(backend): add rate limiting`
  - `feat(backend): add swagger documentation`
  - `test(backend): add contract test and missing risk tests`
  - `chore(backend): enforce hexagonal import boundaries with eslint`
  - `docs(backend): document architecture, api and coverage`

## Done when

- [ ] Every risk test exists and passes.
- [ ] The README has the folder architecture, data model link, API table, Swagger link and coverage results.
- [ ] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [ ] The gateway's name does not appear in the repo.
