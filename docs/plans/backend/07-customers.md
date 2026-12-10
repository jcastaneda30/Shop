# Backend 07 — UC-05 Register customer, UC-06 Get customer

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- `POST /customers` creates a customer, or updates the name and phone of an existing email.
- `GET /customers/:id` returns it.
- Both return masked contact data.

The app has no login: the email identifies the guest customer.

**Use cases:** UC-05 `RegisterCustomerUseCase`, UC-06 `GetCustomerUseCase`.

**Requirements covered:**
- "The API must have stock, transactions, customers and deliveries."
- "Correct use of HTTP methods and status codes": 201 when created, 200 when updated.
- "Safely handling sensitive data."

**Branch:** `feat/uc-05-customers` · **Depends on:** [02](02-shared-kernel.md).

## Contract

[`POST /customers`](../api-contract.md#post-customers-uc-05) and [`GET /customers/:id`](../api-contract.md#get-customersid-uc-06).

## Files

- Create: `src/customers/domain/entities/customer.ts`, `customer.spec.ts`
- Create: `src/customers/domain/value-objects/email.ts`, `phone.ts`, and their specs
- Create: `src/customers/domain/services/contact-masking.ts`, `contact-masking.spec.ts`
- Create: `src/customers/domain/ports/customer-repository.ts` (`CUSTOMER_REPOSITORY`)
- Create: `src/customers/domain/errors/customer-errors.ts` (`CUSTOMER_NOT_FOUND`)
- Create: `src/customers/application/use-cases/register-customer-use-case.ts`, `get-customer-use-case.ts`, and their specs
- Create: `src/customers/infrastructure/persistence/prisma-customer-repository.ts`, `customer-mapper.ts`, and their specs
- Create: `src/customers/infrastructure/http/customers.controller.ts`, `dto/create-customer-request.dto.ts`, `dto/customer-response.dto.ts`, the controller spec
- Create: `src/customers/infrastructure/customers.module.ts` (exports `CUSTOMER_REPOSITORY` for [08](08-create-and-pay-transaction.md))
- Create: `test/support/in-memory-customer-repository.ts`, `test/customers.e2e-spec.ts`
- Modify: `error-status-map.ts`

## Steps

- [ ] **Step 1: Value objects and entity**

  Tests first:
  - `Email.create`: trims, lowercases, validates the format and the 254 limit.
  - `Phone.create`: matches `^\+?\d{7,19}$`.
  - `Customer.create` and `customer.updateContact(fullName, phone)`.

- [ ] **Step 2: Masking**

  - `maskEmail('jane@example.com')` → `j***@example.com`.
  - `maskPhone('+573001234567')` → `*******4567` (every character but the last 4 becomes `*`).

  Test edge cases: one-letter local part, short phones.

- [ ] **Step 3: Port**

  ```ts
  export interface CustomerRepository {
    upsertByEmail(data: { fullName: string; email: Email; phone: Phone }): Promise<{ customer: Customer; created: boolean }>;
    findById(id: string): Promise<Customer | null>;
  }
  ```

- [ ] **Step 4: Failing use case tests**

  `RegisterCustomerUseCase`:
  - A new email returns `{ customer, created: true }`.
  - An existing email updates the name and phone and returns `created: false`, with the same ID as before.
  - An invalid email or phone returns `err` on the failure track.

  `GetCustomerUseCase`: found, and `CUSTOMER_NOT_FOUND`.

- [ ] **Step 5: Implement the use cases**

- [ ] **Step 6: Prisma adapter**

  `upsertByEmail`:
  - Uses `prisma.customer.upsert({ where: { email }, create, update: { fullName, phone } })`.
  - Knows whether the row was created by comparing `createdAt` with `updatedAt`, or by doing `findUnique` and then `create` or `update` inside a transaction. Pick one and test it.
  - Two concurrent first requests with the same email can fail with Prisma error `P2002`. Catch it and retry once.

  Specs cover create, update and the `P2002` retry with a mocked Prisma.

- [ ] **Step 7: Controller**

  - `POST /customers` with `CreateCustomerRequestDto`. It answers 201 or 200 depending on `created`: use `@Res({ passthrough: true })` to set the status.
  - `GET /customers/:id` with `ParseUUIDPipe`.
  - Both map the output to `CustomerResponseDto` with masked data.

- [ ] **Step 8: E2E**

  - The first POST returns 201 and the masked body.
  - The same email in another case (`JANE@example.com`) returns 200 with the same ID and the new name.
  - An invalid email returns 400 with `details.fields`.
  - An extra field returns 400.
  - `GET /customers/:id` returns 200, an unknown ID 404, and a malformed one 400.

- [ ] **Step 9: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commits:
  - `feat(backend): add customer entity, value objects and masking`
  - `feat(backend): add register and get customer use cases and endpoints`

## Risk tests

- No response ever contains the full email or phone.
- Two concurrent POSTs with a new email create one customer.
- No endpoint looks customers up by email.

## Done when

- [ ] The customer has its own port and Prisma adapter, and `CUSTOMER_REPOSITORY` is exported for the transactions module.
- [ ] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [ ] The gateway's name does not appear in the repo.
