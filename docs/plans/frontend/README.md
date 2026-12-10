# Frontend work plan

Ten tasks, done in order. Each one is a branch from `develop` and a pull request back to it. Rules: [../../../frontend/AGENTS.md](../../../frontend/AGENTS.md). Contract: [../api-contract.md](../api-contract.md).

The frontend never needs the backend to be finished:
- Unit tests mock the API client with fixtures copied from the contract.
- Manual browser checks use a local backend if one is running; otherwise they use the dev fixtures server from [01](01-foundation.md).

| # | Task | Use case | Branch | Depends on |
|---|---|---|---|---|
| 01 | [Foundation](01-foundation.md) | — | `chore/fe-foundation` | — |
| 02 | [Product list](02-product-list.md) | FE-01 | `feat/fe-01-product-list` | 01 |
| 03 | [Product page](03-product-page.md) | FE-02 | `feat/fe-02-product-page` | 02 |
| 04 | [Checkout modal](04-checkout-modal.md) | FE-03 | `feat/fe-03-checkout-modal` | 03 |
| 05 | [Card tokenization](05-card-tokenization.md) | FE-04 | `feat/fe-04-card-tokenization` | 04 |
| 06 | [Summary backdrop](06-summary-backdrop.md) | FE-05 | `feat/fe-05-summary-backdrop` | 05 |
| 07 | [Pay and poll](07-pay-and-poll.md) | FE-06 | `feat/fe-06-pay-and-poll` | 06 |
| 08 | [Final status and recovery](08-final-status-and-recovery.md) | FE-07 | `feat/fe-07-final-status-and-recovery` | 07 |
| 09 | [Quality and responsive](09-quality-and-responsive.md) | — | `chore/fe-quality-and-responsive` | 08 |
| 10 | [Deploy on S3 and CloudFront](10-deploy-s3-cloudfront.md) | — | `chore/fe-deploy-s3-cloudfront` | 09 |

## Flow and steps

| Requirement step | Screen | `checkout.step` |
|---|---|---|
| 0. List of products | `/` | — |
| 1. Product page | `/products/:id` | `idle` |
| 2. Credit card and delivery info | Modal over the product page | `form` |
| 3. Summary | Backdrop over the product page | `summary` |
| (paying) | Backdrop with a progress state | `paying` |
| 4. Final status | Result screen | `result` |
| 5. Product page | `/products/:id`, stock refreshed | `idle` |

## What is stored where

| Data | Where | Survives refresh |
|---|---|---|
| Step, productId, quantity | Redux, persisted | Yes |
| customerId, customer and shipping form data | Redux, persisted | Yes, and reused for the next purchase |
| transactionId, idempotencyKey, last known status | Redux, persisted | Yes |
| Card number, CVC, expiry, holder | Local state of the card form | No, never stored |
| Card token | In-memory token vault (module scope, not Redux) | No |
| Products, quote, checkout config | Redux, not persisted | No, fetched again |

## Every task file has

1. Goal, use case, requirements covered, branch, depends on.
2. Contract: the part of [../api-contract.md](../api-contract.md) it consumes.
3. Files.
4. Steps, test-first, as checkboxes.
5. Risk tests.
6. Verification and commit.
7. Done when.

The "Done when" list of every task includes the [Definition of done in AGENTS.md](../../../frontend/AGENTS.md#definition-of-done).
