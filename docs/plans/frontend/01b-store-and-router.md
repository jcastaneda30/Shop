# Frontend 01b — Store, persistence and router

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Build the app shell the feature tasks rely on:
- the router;
- the Redux store with typed hooks, and the API client injected into thunks;
- the checkout slice state;
- persistence of a whitelist to `localStorage`, validated on load.

**Use cases:** none.

**Requirements covered:**
- "Redux is mandatory."
- "Follow Flux Architecture guidelines as much as possible. Additionally, store the payment transaction data securely in the application state or localStorage."
- "Must be resilient: recover the client's progress after a page refresh."
- "Single Page App (SPA)."
- Documentation: "State management (Redux store structure)."

**Branch:** `chore/fe-store-and-router` · **Depends on:** [01a](01a-api-client.md).

## Contract

None directly. The store's thunk extra argument carries the API client from [01a](01a-api-client.md).

## Files

- Create: `src/app/store.ts`, `src/app/hooks.ts`, `src/app/rootReducer.ts`, `src/app/router.tsx`, `src/app/AppProviders.tsx`
- Create: `src/app/persistence/persistedState.ts`, `persistedState.test.ts`: whitelist, versioned key, type guard
- Create: `src/features/checkout/checkoutSlice.ts`, `checkoutSlice.test.ts`: state and actions only; behavior comes in later tasks
- Modify: `src/main.tsx`, `src/App.tsx`, `package.json` (`react-router`, `@reduxjs/toolkit`, `react-redux`, already allowed by the stack in `frontend/AGENTS.md`), `frontend/README.md`

## Steps

- [x] **Step 1: Router**

  Install `react-router`. It is already in the stack of `frontend/AGENTS.md`, because the product list and the product page need their own URLs.

  Routes:
  - `/` → `ProductListPage` (placeholder now);
  - `/products/:productId` → `ProductPage` (placeholder now);
  - `*` → `NotFoundPage`.

  The test renders each route with a memory router.

- [x] **Step 2: Store and typed hooks**

  `configureStore` with `rootReducer` and `thunk.extraArgument = { api, cardTokenVault }`. Thunks get their dependencies from there, so tests inject fakes. Export `RootState`, `AppDispatch`, `useAppDispatch` and `useAppSelector`.

- [x] **Step 3: Checkout slice state**

  ```ts
  type CheckoutStep = 'idle' | 'form' | 'summary' | 'paying' | 'result';
  type CheckoutState = {
    step: CheckoutStep;
    productId: string | null;
    quantity: number;
    customerId: string | null;
    customer: { fullName: string; email: string; phone: string } | null;
    shippingAddress: ShippingAddress | null;
    transaction: { id: string; status: TransactionStatus } | null;
    idempotencyKey: string | null;
  };
  ```

  Actions now: `startCheckout({ productId, quantity })`, `goToStep`, `resetCheckout` (keeps the customer and shipping data). Reducer tests for each.

  The token never goes in this state. `cardTokenVault` in the thunk's extra argument is a placeholder now (`get`, `set`, `clear`) and is implemented in [05](05-card-tokenization.md).

- [x] **Step 4: Persistence**

  Tests first:
  - `selectPersistedState(state)` returns **only** the whitelisted fields from [What is stored where](README.md#what-is-stored-where).
  - `loadPersistedState(storage)` returns `undefined` when the stored value is missing, is not valid JSON, has another `version`, or fails the type guard.
  - A test asserts that no persisted key contains `card`, `cvc`, `number` or `token`.

  Implement:
  - a `store.subscribe` that writes `{ version: 1, checkout: ... }` to `localStorage['shop:v1']`, throttled to 500 ms;
  - `preloadedState` from `loadPersistedState`.

- [x] **Step 5: README**

  Add to `frontend/README.md`:
  - **State management:** the store tree (slices and their fields) and what is persisted and why.
  - **Folder structure.**

- [x] **Step 6: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`.

  Commits:
  - `feat(frontend): add router and redux store with typed hooks`
  - `feat(frontend): persist checkout whitelist to localstorage with validation`

## Risk tests

- Corrupted or old `localStorage` data is discarded, and the app starts clean.
- The persisted state never contains card fields or the token.

## Done when

- [x] The README documents the Redux store structure.
- [x] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` (≥ 80 %) pass.
- [x] The gateway's name does not appear in the repo.
