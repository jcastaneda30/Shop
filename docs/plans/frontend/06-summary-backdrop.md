# Frontend 06 — FE-05 Summary in a backdrop

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After the card is tokenized, a backdrop component shows the payment summary:
- the product, quantity and card (brand and last 4 digits);
- the product amount, base fee, delivery fee and total, exactly as the backend's quote returns them;
- the two terms checkboxes with their links;
- the pay button.

**Use case:** FE-05.

**Requirements covered:**
- "Show the payment summary that includes Product amount, Base fee (always added) and Delivery Fee, with a payment button in a backdrop component."
- "Product exists and has availability before buying." The quote re-checks it.
- The gateway requires the user to accept both contracts explicitly.

**Branch:** `feat/fe-05-summary-backdrop` · **Depends on:** [05](05-card-tokenization.md).

## Contract

[`GET /products/:id/quote`](../api-contract.md#get-productsidquotequantity2-uc-03); the acceptance part of [`GET /checkout/config`](../api-contract.md#get-checkoutconfig-uc-04).

## The backdrop component

It follows the Material backdrop pattern: two layers.
- **Back layer:** the product context (thumbnail, name, quantity), dimmed.
- **Front layer:** a sheet that slides up from the bottom with the summary.

Build it from the Radix `Dialog` primitive already in the project, for the focus trap, Escape and `aria-modal`, styled with Tailwind. Do not add a component library.
- At 375 × 667 the front layer takes up to 85 % of the height and scrolls inside, with the pay button fixed at its bottom.
- From `md` the front layer is centered, with a maximum width.

## Files

- Create: `src/components/Backdrop.tsx`, `Backdrop.test.tsx`
- Create: `src/features/checkout/SummaryBackdrop.tsx`, `SummaryBackdrop.test.tsx`, `AmountRow.tsx`
- Modify: `checkoutThunks.ts` (`fetchQuote`), `checkoutSlice.ts` (`quote` state, not persisted; `acceptedTerms`, not persisted) and their tests

## Steps

- [x] **Step 1: Backdrop component**

  Props: `open`, `onClose`, `backLayer`, `title`, `children`, `footer`.

  Tests:
  - It renders as a dialog with the title as its accessible name.
  - Escape and the close button call `onClose`.
  - Focus moves inside on open and returns on close.
  - The footer is always rendered.

- [ ] **Step 2: Quote thunk**

  `fetchQuote({ productId, quantity })` runs when `step` becomes `summary`.
  - Success stores the quote.
  - `INSUFFICIENT_STOCK`:
    1. show "Only N units are left" from `details.availableStock`;
    2. offer "Change quantity", which closes the backdrop, sets `step: 'idle'`, clears the vault and refreshes the product.
  - `PRODUCT_NOT_FOUND`: the product is gone; go back to the list.

- [ ] **Step 3: Summary content**

  - Rows: product amount, base fee, delivery fee, then the total in bold, each with `formatMoney` and **no arithmetic in the frontend**.
  - The card shows as "VISA •••• 4242".
  - Two checkboxes, each with a link to its `permalink` (opens in a new tab, `rel="noopener noreferrer"`):
    - "I accept the terms and conditions";
    - "I authorize the processing of my personal data".
  - The pay button is disabled until both are checked and the quote is loaded.
  - "Edit details" goes back to `form`, clearing the vault, because the card has to be entered again.

- [ ] **Step 4: Idempotency key**

  When the summary opens and there is no key, generate one with `crypto.randomUUID()` and store it in `checkout.idempotencyKey`, which is persisted. [07a](07a-pay-transaction.md) uses it.

  Test: the key is created once and survives re-renders.

- [ ] **Step 5: Tests**

  - Amounts are shown exactly as in the fixture.
  - The pay button is disabled until both boxes are checked.
  - The links have the permalinks.
  - The insufficient stock path.
  - "Edit details" clears the vault.
  - A test that changes the fixture's `totalInCents` to a value that is **not** the sum, and checks that the UI shows the backend's value. This proves the frontend does not recalculate.

- [ ] **Step 6: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`. Check the backdrop at 375 × 667 and 1280 px: nothing cut off, the button reachable, the internal scroll working.

  Commits:
  - `feat(frontend): add backdrop component`
  - `feat(frontend): add payment summary with quote and terms acceptance`

## Risk tests

- The frontend never calculates or sends an amount.
- Paying is impossible without accepting both terms.
- Stock that runs out between the product page and the summary is reported before paying.

## Done when

- [ ] The summary is visibly a backdrop (back layer and front layer) on mobile.
- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
