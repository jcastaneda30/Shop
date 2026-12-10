# Backend 02 — Shared kernel: Result, errors, validation, security headers

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the pieces every use case and controller relies on:
- the `Result` type for Railway Oriented Programming,
- the domain error to HTTP mapping,
- the global exception filter,
- the global `ValidationPipe`,
- helmet and CORS.

**Use cases:** none (shared).

**Requirements covered:**
- "Use Railway Oriented Programming (ROP) for the Use Cases."
- "Business logic must NOT be handled within the routing / controller layer."
- "Validations on each endpoint."
- "Correct use of HTTP methods and status codes."
- Bonus: "OWASP alignment, HTTPS and security headers."

**Branch:** `feat/be-shared-kernel` · **Depends on:** [01b](01b-database-prisma.md).

## Contract

[Conventions](../api-contract.md#conventions), [DTOs and validation](../api-contract.md#dtos-and-validation-backend) and [Error codes](../api-contract.md#error-codes): the error body shape and the code-to-status table.

## Files

- Create: `src/shared/domain/result.ts`, `result.spec.ts`
- Create: `src/shared/domain/domain-error.ts` (base type: `{ code: string }`)
- Create: `src/shared/infrastructure/http/error-status-map.ts`, `send-result.ts`, `domain-exception.filter.ts`, `all-exceptions.filter.ts`, `validation-exception-factory.ts`, and their specs
- Create: `src/shared/infrastructure/http/idempotency-key.decorator.ts`, `idempotency-key.pipe.ts`, and their specs
- Modify: `src/main.ts` (bootstrap), `package.json` (`class-validator`, `class-transformer`, `helmet`)

## Steps

- [ ] **Step 1: Failing tests for `Result`**

  `result.spec.ts` covers:
  - `ok`, `err`, `isOk`, `isErr`;
  - `map` (only on success), `mapErr` (only on failure);
  - `andThen` (stops at the first failure);
  - `andThenAsync` (same, with promises);
  - `combine` (all succeed, or the first failure).

  Run: `npm test -- result`. Expected: FAIL.

- [ ] **Step 2: Implement `Result`**

  ```ts
  export type Ok<T> = { readonly ok: true; readonly value: T };
  export type Err<E> = { readonly ok: false; readonly error: E };
  export type Result<T, E> = Ok<T> | Err<E>;
  export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
  export const err = <E>(error: E): Err<E> => ({ ok: false, error });
  // map, mapErr, andThen, andThenAsync, combine
  ```

  No library. Run the tests. Expected: PASS with 100 % coverage of the file.

- [ ] **Step 3: Failing tests for the error mapping**

  `error-status-map.spec.ts` checks every code in the contract's error table against its status, and that an unknown code maps to 500.

  `send-result.spec.ts` checks the helper controllers use:
  - `ok` returns the mapped DTO with the given success status;
  - `err` throws an `HttpException` whose body is `{ statusCode, code, message, details? }`.

- [ ] **Step 4: Implement the mapping**

  `ERROR_STATUS: Record<string, HttpStatus>` is the only place in the code where an error code meets an HTTP status. Each feature adds its codes here when it introduces them.

- [ ] **Step 5: Exception filters**

  - `AllExceptionsFilter`: anything unexpected becomes `500 INTERNAL_ERROR`, with no stack and no message from the error. The error is logged with Nest's `Logger`, with request bodies redacted.
  - `HttpException`s keep their status and the contract body.
  - The throttler's 429 becomes `RATE_LIMITED` (the throttler is added in [13](13-quality-and-security.md)).

  Specs cover each branch.

- [ ] **Step 6: Validation pipe**

  Install `class-validator` and `class-transformer`. In `main.ts`, register `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory })`. `exceptionFactory` builds `400 VALIDATION_ERROR` with `details.fields` (a field path such as `shippingAddress.city` and the failed constraints).

  Test it with a small DTO, including a nested one with `@ValidateNested()` and `@Type()`, and an extra field `totalInCents` that must be rejected.

- [ ] **Step 7: Idempotency key decorator and pipe**

  - `@IdempotencyKey()` reads the `Idempotency-Key` header.
  - `IdempotencyKeyPipe` checks that it is a UUID v4, and otherwise throws `400 IDEMPOTENCY_KEY_REQUIRED`.

  Specs cover a missing header, an invalid value and a valid one. [08](08-create-and-pay-transaction.md) uses them.

- [ ] **Step 8: Security headers and CORS**

  - Install `helmet` and register it in `main.ts`.
  - `enableCors({ origin: config.corsOrigin, methods: ['GET', 'POST'], allowedHeaders: ['Content-Type', 'Idempotency-Key'] })`.
  - Disable `x-powered-by`.
  - `app.enableShutdownHooks()`, which the SQS consumer and the stock release job need.

  Extend `test/app.e2e-spec.ts`:
  - `GET /health` returns helmet's headers (`strict-transport-security`, `x-content-type-options`).
  - An unknown route returns the contract error body with 404.

- [ ] **Step 9: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`. Expected: all PASS.

  Commits:
  - `feat(backend): add result type for railway oriented programming`
  - `feat(backend): map domain errors to http responses`
  - `feat(backend): add global validation, idempotency key pipe, helmet and cors`

## Risk tests

- An unexpected exception never leaks its message or stack.
- A body with an amount field is rejected with `400 VALIDATION_ERROR`.
- Invalid nested objects are validated, not ignored.

## Done when

- [ ] `Result` and the error mapping are 100 % covered.
- [ ] No error code is mapped to a status outside `error-status-map.ts`.
- [ ] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [ ] The gateway's name does not appear in the repo.
