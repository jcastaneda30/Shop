# Frontend 04 — FE-03 Checkout modal: customer, delivery and card

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Pay with credit card" opens a modal with three sections:
- customer data;
- delivery address;
- credit card.

The card is validated in the browser (Luhn, brand with its logo, expiry, CVC, holder). On submit the customer is registered with `POST /customers`. Customer and delivery data survive a refresh. Card data never leaves the component.

**Use case:** FE-03.

**Requirements covered:**
- "Show the customer the payment type button 'Pay with credit card', which opens a Modal requesting Credit Card info."
- "Customer will complete Credit Card data, which must be validated (MasterCard and VISA number card detection logos is a plus), and Delivery information."
- "Credit card data must be fake but must follow the structure of credit cards."
- "Must be resilient: recover the client's progress after a page refresh."

**Branch:** `feat/fe-03-checkout-modal` · **Depends on:** [03](03-product-page.md).

## Contract

[`POST /customers`](../api-contract.md#post-customers-uc-05), and the field rules of `ShippingAddressDto` in [`POST /transactions`](../api-contract.md#post-transactions-uc-07). The frontend uses the same limits, so the backend never rejects what the form accepted.

## Files

- Create: `src/lib/cardValidation.ts`, `cardValidation.test.ts`
- Create: `src/lib/formValidation.ts`, `formValidation.test.ts`: customer and shipping rules, matching the contract
- Create: `src/components/CardBrandLogo.tsx` and its test, plus `src/assets/card-brands/visa.svg` and `mastercard.svg`
- Create: `src/features/checkout/CheckoutModal.tsx`, `CustomerFields.tsx`, `ShippingFields.tsx`, `CardFields.tsx`, and their tests
- Create: `src/features/checkout/checkoutThunks.ts`, `checkoutThunks.test.ts` (`registerCustomer`)
- Modify: `checkoutSlice.ts` (`saveCustomer`, `saveShippingAddress`, `customerRegistered`) and its test
- Create: `src/components/ui/` shadcn `dialog`, `label`, `form` pieces as needed, with tests

## Steps

- [ ] **Step 1: Card validation**

  Tests first, using only well-known fake numbers.
  - `detectBrand(number)`:
    - `4…` is `visa`;
    - `51–55…` and `2221–2720…` are `mastercard`;
    - anything else is `unknown`.
  - `isValidLuhn`: `4242 4242 4242 4242` and `5555 5555 5555 4444` are true, and the same numbers with one digit changed are false.
  - `isValidExpiry('MM/YY', today)`: valid until the last day of that month. Test the boundary on the last day and on the first day of the next month.
  - `isValidCvc`: exactly 3 digits.
  - `isValidHolder`: required, letters and spaces, 3–60 chars.
  - `validateCard(fields, today)` returns a field-to-message map.
  - An `unknown` brand is rejected with "Only VISA and MasterCard are accepted".

- [ ] **Step 2: Customer and shipping validation**

  The same rules as the contract DTOs: name 3–120 chars, email, phone `^\+?\d{7,19}$`, address line 5–200, city and region 2–100, optional 6-digit postal code, country `CO`. Test each rule.

- [ ] **Step 3: Modal layout**

  - A shadcn `Dialog`, opened when `checkout.step === 'form'`.
  - The content scrolls inside the dialog. At 375 × 667 it takes the full screen, with the header and the submit button always visible.
  - Three sections with headings.
  - Closing the modal sets `step: 'idle'` and keeps the customer and shipping data.

- [ ] **Step 4: Card fields**

  - Local `useState` only.
  - The number is formatted in groups of 4 while typing, and the brand logo (SVG, `aria-hidden`, with the brand name as visible text) shows next to it.
  - Inputs:
    - number: `autocomplete="cc-number"`, `inputMode="numeric"`;
    - expiry: a single `MM/YY` field with `autocomplete="cc-exp"`, auto-inserting `/`;
    - CVC: `autocomplete="cc-csc"`, `inputMode="numeric"`, `maxLength=3`;
    - holder: `autocomplete="cc-name"`.
  - Errors show on blur and on submit, linked with `aria-describedby`.

- [ ] **Step 5: Customer and shipping fields**

  - Controlled by Redux: each change dispatches `saveCustomer` or `saveShippingAddress`, which are persisted, so a refresh refills them.
  - "Same as customer" copies the name and phone into the recipient fields.
  - Inputs use `autocomplete` (`name`, `email`, `tel`, `address-line1`, `address-level2`, `address-level1`, `postal-code`).

- [ ] **Step 6: Submit**

  1. Validate everything. On errors, focus the first invalid field and stop.
  2. `registerCustomer` thunk: `POST /customers`, then store `customerId`.
     - On `VALIDATION_ERROR`, show the field messages.
     - On another error, show a retry message.
  3. Hand the card fields to the tokenization step. In this task that is a stub that receives them and resolves; it is replaced in [05](05-card-tokenization.md).
  4. Clear the card fields.

  The submit button is disabled while the request runs.

- [ ] **Step 7: Tests**

  - The modal opens on "Pay with credit card" and closes keeping the data.
  - Every invalid field shows its message.
  - A valid submit calls `POST /customers` once with the trimmed values.
  - `customerId` is stored.
  - The card inputs are empty after submit.
  - Data typed in the customer section is still there after re-creating the store from `localStorage` (refresh).

- [ ] **Step 8: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`. Check the modal at 375 × 667: no cut-off fields, the keyboard does not hide the focused field, and the internal scroll works.

  Commits:
  - `feat(frontend): add card validation with luhn, brand, expiry and cvc`
  - `feat(frontend): add checkout modal with customer, shipping and card fields`
  - `feat(frontend): register customer on checkout submit`

## Risk tests

- The persisted state never contains card fields.
- Only VISA and MasterCard pass, and only numbers that pass Luhn.
- A double click on submit sends one `POST /customers`.

## Done when

- [ ] The modal fits 375 × 667, with the submit button always reachable.
- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
