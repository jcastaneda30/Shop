# Frontend 01a — API client, types, guards and fixtures

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the rest of the frontend one typed way to talk to the backend:
- a TypeScript type and a hand-written type guard for every contract response;
- contract fixtures, used by the tests and by the fixtures server in [01c](01c-fixtures-server.md);
- an API client that never throws and never lets a response with an unexpected shape through.

No UI and no store in this task.

**Use cases:** none.

**Requirements covered:**
- "Single Page App (SPA)": the client the SPA uses for every call.
- Data validated at the boundaries (frontend `AGENTS.md`).

**Branch:** `chore/fe-api-client` · **Depends on:** nothing.

## Contract

All of [../api-contract.md](../api-contract.md): the shared shapes, the error body and every response, as TypeScript types and type guards.

## Files

- Create: `src/services/apiTypes.ts`, `apiGuards.ts`, `apiGuards.test.ts`
- Create: `src/services/apiClient.ts`, `apiClient.test.ts`
- Create: `src/services/fixtures/` with one fixture per contract response

## Steps

- [ ] **Step 1: API types and guards**

  One type and one hand-written guard per contract response (`isProductPage`, `isProduct`, `isQuote`, `isCheckoutConfig`, `isCustomer`, `isTransaction`, `isDelivery`, `isApiError`). Tests feed each guard its fixture (true) and broken copies (false).

- [ ] **Step 2: API client**

  `createApiClient(baseUrl, fetchImpl)` has one method per endpoint. Each method returns `Promise<ApiResult<T>>`, which is `{ ok: true, data, status } | { ok: false, error: { code, message, status } }`.
  - It never throws for HTTP errors.
  - A response that fails its guard becomes `{ code: 'INVALID_RESPONSE' }`.
  - A network failure becomes `{ code: 'NETWORK_ERROR' }`.
  - `createTransaction(body, idempotencyKey)` sends the `Idempotency-Key` header.

  Tests use a fake `fetch`: success, contract error body, invalid body, network error, and the header sent.

- [ ] **Step 3: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`.

  Commits:
  - `feat(frontend): add api types, response guards and contract fixtures`
  - `feat(frontend): add typed api client`

## Risk tests

- An API response with an unexpected shape never reaches the caller as data.
- An HTTP error or a network failure never throws.

## Done when

- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` (≥ 80 %) pass.
- [ ] The gateway's name does not appear in the repo.
