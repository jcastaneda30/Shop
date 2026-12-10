# Frontend 01 — Foundation: store, persistence, router, API client

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the base the feature tasks rely on:
- the Redux store with typed hooks;
- persistence of a whitelist to `localStorage`, validated on load;
- the router;
- the API client with type guards for every contract response;
- contract fixtures;
- a small fixtures server for manual checks without the backend.

**Use cases:** none.

**Requirements covered:**
- "Redux is mandatory."
- "Follow Flux Architecture guidelines as much as possible. Additionally, store the payment transaction data securely in the application state or localStorage."
- "Must be resilient: recover the client's progress after a page refresh."
- "Single Page App (SPA)."
- Documentation: "State management (Redux store structure)."

**Branch:** `chore/fe-foundation` · **Depends on:** nothing.

## Contract

All of [../api-contract.md](../api-contract.md): the shared shapes, the error body and every response, as TypeScript types and type guards.

## Files

- Create: `src/app/store.ts`, `src/app/hooks.ts`, `src/app/rootReducer.ts`, `src/app/router.tsx`, `src/app/AppProviders.tsx`
- Create: `src/app/persistence/persistedState.ts`, `persistedState.test.ts`: whitelist, versioned key, type guard
- Create: `src/services/apiTypes.ts`, `apiGuards.ts`, `apiGuards.test.ts`
- Create: `src/services/apiClient.ts`, `apiClient.test.ts`
- Create: `src/services/fixtures/` with one fixture per contract response, also used by tests
- Create: `dev/fixtures-server.mjs` (a Node `http` server, no dependency) and the `npm run dev:fixtures` script
- Create: `src/features/checkout/checkoutSlice.ts`, `checkoutSlice.test.ts`: state and actions only; behavior comes in later tasks
- Modify: `src/main.tsx`, `src/App.tsx`, `package.json` (`react-router`, already allowed by the stack in `frontend/AGENTS.md`), `frontend/README.md`

## Steps

- [ ] **Step 1: Router**

  Install `react-router`. It is already in the stack of `frontend/AGENTS.md`, because the product list and the product page need their own URLs.

  Routes:
  - `/` → `ProductListPage` (placeholder now);
  - `/products/:productId` → `ProductPage` (placeholder now);
  - `*` → `NotFoundPage`.

  The test renders each route with a memory router.

- [ ] **Step 2: Store and typed hooks**

  `configureStore` with `rootReducer` and `thunk.extraArgument = { api, cardTokenVault }`. Thunks get their dependencies from there, so tests inject fakes. Export `RootState`, `AppDispatch`, `useAppDispatch` and `useAppSelector`.

- [ ] **Step 3: Checkout slice state**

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

- [ ] **Step 4: Persistence**

  Tests first:
  - `selectPersistedState(state)` returns **only** the whitelisted fields from [What is stored where](README.md#what-is-stored-where).
  - `loadPersistedState(storage)` returns `undefined` when the stored value is missing, is not valid JSON, has another `version`, or fails the type guard.
  - A test asserts that no persisted key contains `card`, `cvc`, `number` or `token`.

  Implement:
  - a `store.subscribe` that writes `{ version: 1, checkout: ... }` to `localStorage['shop:v1']`, throttled to 500 ms;
  - `preloadedState` from `loadPersistedState`.

- [ ] **Step 5: API types and guards**

  One type and one hand-written guard per contract response (`isProductPage`, `isProduct`, `isQuote`, `isCheckoutConfig`, `isCustomer`, `isTransaction`, `isDelivery`, `isApiError`). Tests feed each guard its fixture (true) and broken copies (false).

- [ ] **Step 6: API client**

  `createApiClient(baseUrl, fetchImpl)` has one method per endpoint. Each method returns `Promise<ApiResult<T>>`, which is `{ ok: true, data, status } | { ok: false, error: { code, message, status } }`.
  - It never throws for HTTP errors.
  - A response that fails its guard becomes `{ code: 'INVALID_RESPONSE' }`.
  - A network failure becomes `{ code: 'NETWORK_ERROR' }`.
  - `createTransaction(body, idempotencyKey)` sends the `Idempotency-Key` header.

  Tests use a fake `fetch`: success, contract error body, invalid body, network error, and the header sent.

- [ ] **Step 7: Fixtures server**

  `dev/fixtures-server.mjs` serves the contract fixtures on port 3001. It has scripted behavior for manual checks:
  - `POST /transactions` returns `PENDING`;
  - `GET /transactions/:id` returns `APPROVED` after 3 calls;
  - a product with `stock: 0`;
  - a quantity above 5 returns `409`.

  `npm run dev:fixtures`, then `VITE_API_URL=http://localhost:3001 npm run dev`. It is not part of the app bundle or of coverage.

- [ ] **Step 8: README**

  Add to `frontend/README.md`:
  - **State management:** the store tree (slices and their fields) and what is persisted and why.
  - **Folder structure.**
  - **Running against fixtures.**

- [ ] **Step 9: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`.

  Commits:
  - `feat(frontend): add router and redux store with typed hooks`
  - `feat(frontend): persist checkout whitelist to localstorage with validation`
  - `feat(frontend): add typed api client with response guards and fixtures`
  - `chore(frontend): add fixtures server for manual checks`

## Risk tests

- Corrupted or old `localStorage` data is discarded, and the app starts clean.
- The persisted state never contains card fields or the token.
- An API response with an unexpected shape never reaches a reducer.

## Done when

- [ ] The README documents the Redux store structure.
- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` (≥ 80 %) pass.
- [ ] The gateway's name does not appear in the repo.
