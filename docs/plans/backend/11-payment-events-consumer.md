# Backend 11 — UC-11 Payment events consumer (SQS)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The backend listens to the `payment-events` SQS queue. For each event it:
1. checks the event's checksum;
2. asks the gateway for the real status;
3. finalizes the transaction through UC-09.

This makes the final status arrive without waiting for the frontend's polling.

**Use cases:** UC-11 `HandlePaymentEventUseCase`.

**Requirements covered:**
- "Check the final transaction status from the backend (... webhook optional if the events URL can be configured)."
- "Once payment is completed or failed: update the transaction ..., assign the product ..., update the stock."

**Branch:** `feat/uc-11-payment-events-consumer` · **Depends on:** [09](09-get-and-sync-transaction.md).

## Contract

Not part of the HTTP API. See [Not part of the HTTP API](../api-contract.md#not-part-of-the-http-api).

## How events arrive

```text
Payment gateway ──POST webhook──► AWS API Gateway ──direct integration──► SQS payment-events ──► backend consumer
                                                                            └── after 5 failed receives ──► payment-events-dlq
```

- API Gateway writes the raw body, plus the checksum header, as the message. It is created in [14b](14b-deploy-ecs.md).
- Locally, LocalStack has the queues from [01a](01a-docker-compose.md). A test sends messages to them directly.
- The gateway's events URL is set in its dashboard. Until it is, sync-on-read ([09](09-get-and-sync-transaction.md)) still resolves every transaction.

## Gateway facts to verify first

The events page of the gateway's docs has not been read yet. Before step 3:
1. Read it.
2. Write here the exact event body for `transaction.updated`, the checksum algorithm and the header name.

The docs page could not be read from this environment, so the code follows the expected shape below. Check it against the docs, and against a real sandbox event, before enabling the events URL:
- event type `transaction.updated`;
- checksum in the body at `signature.checksum`, not in a header;
- the `reference` must be in the event, and the gateway's own answer for the payment must carry the same reference.

What is expected:
- The body has `event`, `data.transaction` (`id`, `reference`, `status`), `signature.properties` (a list of paths inside `data`), `signature.checksum` and `timestamp`.
- `checksum` = SHA-256 of the values at `signature.properties`, concatenated in order, then `timestamp`, then the events secret.

## Files

- Create: `src/transactions/domain/ports/payment-event-verifier.ts` (`verify(rawEvent): Result<PaymentEvent, InvalidPaymentEvent>`)
- Create: `src/transactions/application/use-cases/handle-payment-event-use-case.ts` and its spec
- Create: `src/transactions/infrastructure/messaging/checksum-payment-event-verifier.ts` and its spec
- Create: `src/transactions/infrastructure/messaging/sqs-payment-events-consumer.ts` and its spec
- Modify: `transactions.module.ts`, `package.json` (`@aws-sdk/client-sqs`)
- Create: `test/payment-events.e2e-spec.ts`

## Steps

- [x] **Step 1: Verifier**

  Tests first. Use an event built in the test with a known secret:
  - a valid checksum returns `ok(PaymentEvent)` with `externalPaymentId`, `reference` and `status`;
  - a changed value, a wrong checksum, a missing field, an unknown event type or invalid JSON each return `err({ code: 'INVALID_PAYMENT_EVENT' })`.

  Compare checksums with `crypto.timingSafeEqual`.

- [x] **Step 2: Failing use case tests**

  `HandlePaymentEventUseCase.execute(rawEvent)`:
  - Invalid event: `err(INVALID_PAYMENT_EVENT)`, and nothing else happens.
  - Valid event: find the transaction by `reference`, then ask the gateway with `getPaymentStatus`. **The event is only a trigger; the gateway's answer is the truth.**
    - If the status is final, call `FinalizeTransactionUseCase`.
    - `TRANSACTION_ALREADY_FINALIZED` counts as success.
  - Unknown reference: `ok`, logged as a warning. Retrying would never help.
  - Gateway unavailable: `err(PAYMENT_GATEWAY_UNAVAILABLE)`, so the message is retried.
  - The transaction has no `externalPaymentId` yet (the gateway timed out in [08](08-create-and-pay-transaction.md)): store the ID from the event first, then continue.
  - **The transaction is already `ERROR` (expired) but the gateway says `APPROVED`:** log an error naming the transaction, and leave it for manual review. This should be rare thanks to `payment_attempted_at` in [12](12-stock-release-job.md).

- [x] **Step 3: Implement the use case**

- [x] **Step 4: SQS consumer (driving adapter)**

  `SqsPaymentEventsConsumer` implements `OnApplicationBootstrap` and `OnApplicationShutdown`. Its loop:
  1. `ReceiveMessage` with `WaitTimeSeconds: 20` (long polling), `MaxNumberOfMessages: 10`, `VisibilityTimeout: 30`.
  2. For each message, run the use case.
  3. On `ok`, `DeleteMessage`. On `err`, do nothing: the message becomes visible again and, after 5 receives, SQS moves it to the DLQ.
  4. An `INVALID_PAYMENT_EVENT` is deleted at once and logged as a warning: retrying a bad checksum never helps.
  5. If SQS itself fails, wait 5 s and try again. Never crash the app.
  6. Stop cleanly on shutdown: finish the current batch, then exit the loop.

  The consumer is enabled only when `PAYMENT_EVENTS_QUEUE_URL` is set. The client uses `AWS_ENDPOINT_URL` locally (LocalStack).

  Specs mock the SQS client: delete on success, no delete on a retryable error, delete on an invalid event, backoff on an SQS error, stop on shutdown.

- [x] **Step 5: E2E with LocalStack**

  Start the app against LocalStack and the test database. Create a transaction through the fake gateway, and script it to answer `APPROVED`. Send a signed event to the queue. Then wait until it is processed, polling the database for up to 10 s, and check:
  - the transaction is `APPROVED`;
  - one delivery exists;
  - the queue is empty.

  Send the same event again: still one delivery.

- [x] **Step 6: Verify and commit**

  Run: `npm run lint && npm run build && npm run test:cov && npm run test:e2e`.

  Commits:
  - `feat(backend): add payment event verifier and handle payment event use case`
  - `feat(backend): add sqs consumer for payment events`

## Risk tests

- The same event delivered twice: one status change, one delivery.
- A forged event (bad checksum) changes nothing.
- An event that says `APPROVED` while the gateway says `DECLINED`: the gateway wins.
- SQS down: the app keeps serving HTTP.

## Done when

- [x] The events secret is read only from config and never logged.
- [x] `npm run lint`, `npm run build`, `npm run test:cov` and `npm run test:e2e` pass.
- [x] The gateway's name does not appear in the repo.
