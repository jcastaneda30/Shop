# Frontend 02 — FE-01 Product list

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The home page lists the products in pages of 15, with search by name. Each card shows the main image, name, price and stock, and links to the product page.

**Use case:** FE-01.

**Requirements covered:**
- Flow step "0. List of products".
- "Images must render fast."
- "UI interactions must work properly and fit into UI boundaries."
- "Mobile oriented web app."

**Branch:** `feat/fe-01-product-list` · **Depends on:** [01c](01c-fixtures-server.md).

## Contract

[`GET /products`](../api-contract.md#get-products-uc-01).

## Files

- Create: `src/features/products/productsSlice.ts`, `productsSlice.test.ts`, `productsThunks.ts`, `productsThunks.test.ts`, `productsSelectors.ts`
- Create: `src/features/products/ProductListPage.tsx`, `ProductCard.tsx`, `ProductSearch.tsx`, `Pagination.tsx`, and their tests
- Create: `src/lib/formatMoney.ts`, `formatMoney.test.ts`
- Create: `src/components/ui/` shadcn components as needed (`card`, `input`, `skeleton`, `badge`), each tested for the variants used

## Steps

- [ ] **Step 1: Money formatting**

  `formatMoney(25000000)` → `$ 250.000`, using `Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })` on cents / 100. Test it against the exact output string of the runtime.

- [ ] **Step 2: Slice and thunk**

  `fetchProducts({ page, search })` with the `idle | loading | succeeded | failed` status. The error is stored as `{ code, message }`.

  Tests: loading → succeeded with the page data; loading → failed. A newer request cancels the use of an older response: use `createAsyncThunk` with `signal`, or check the request ID.

- [ ] **Step 3: Page, search and pagination**

  - The page and search live in the URL query (`?page=2&search=head`), so a refresh keeps them.
  - The search input is debounced at 300 ms and resets to page 1.
  - Pagination has "Previous" and "Next" and "Page X of Y". Each is disabled at its end.
  - States:
    - loading: skeleton cards with the final size;
    - empty: "No products found";
    - error: a message with a retry button.

- [ ] **Step 4: Product card**

  - The image has `width`, `height`, `alt`, `loading="lazy"` and `decoding="async"`, inside an `aspect-square` box with `object-cover`.
  - The name is clamped to 2 lines.
  - Price with `formatMoney`.
  - Stock as "12 in stock", or an "Out of stock" badge.
  - The whole card is a link to `/products/:id`, with an accessible name.

- [ ] **Step 5: Layout**

  A grid with 2 columns at 375 px, 3 from `md` and 4 from `lg`, and no horizontal scroll. Check it in the browser at 375 × 667 and at 1280 px.

- [ ] **Step 6: Tests**

  Testing Library, with the API mocked through the store's `extraArgument`:
  - renders the cards from the fixture;
  - typing in the search calls the thunk with `search` after the debounce (fake timers);
  - "Next" moves to page 2;
  - the empty and error states;
  - clicking a card navigates to the product page.

- [ ] **Step 7: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`.

  Commits:
  - `feat(frontend): add products slice and fetch thunk`
  - `feat(frontend): add product list page with search and pagination`

## Risk tests

- Fast typing: only the last search result is shown.
- A product without an image shows a placeholder of the same size, so there is no layout shift.

## Done when

- [ ] Checked at 375 × 667 and 1280 px: no horizontal scroll, nothing cut off.
- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
