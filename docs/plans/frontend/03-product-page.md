# Frontend 03 — FE-02 Product page with progressive gallery

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** The product page shows the gallery, name, description, price and units in stock, a quantity selector and the "Pay with credit card" button. The gallery downloads only the image on screen and the next one.

**Use case:** FE-02.

**Requirements covered:**
- "Create a UI or page to show the product and units available in the stock from your store (with description and price)."
- "Show the customer the payment type button 'Pay with credit card'."
- "Images must render fast."

**Branch:** `feat/fe-02-product-page` · **Depends on:** [02](02-product-list.md).

## Contract

[`GET /products/:id`](../api-contract.md#get-productsid-uc-02).

## Gallery rule

Images are downloaded only when needed:
- **On entry:** the main image (position 0) and the second one.
- **When the user moves to image `i`** (swipe, arrows or dots): image `i + 1` is loaded too.
- Images already loaded stay loaded, so going back never downloads again.
- **Jumping with the dots** to image 5 loads 5 and 6, and skips the images in between.
- **Image elements:**
  - an image that was loaded (shown, or next to one shown) is a real `<img>`;
  - every other one is a placeholder of the same aspect ratio;
  - the main image has `fetchPriority="high"`;
  - the others have `decoding="async"`.

Do not rely on `loading="lazy"` here: each browser decides differently what is "near" inside a horizontal carousel, so the state above controls it.

## Files

- Create: `src/features/products/useProgressiveGallery.ts`, `useProgressiveGallery.test.ts`
- Create: `src/features/products/ProductGallery.tsx`, `ProductGallery.test.tsx`
- Create: `src/features/products/QuantitySelector.tsx`, `QuantitySelector.test.tsx`
- Create: `src/features/products/ProductPage.tsx`, `ProductPage.test.tsx`
- Modify: `productsSlice.ts` (add `selectedProduct` and `fetchProduct`), `productsThunks.ts` and their tests

The gallery rule is already in `frontend/AGENTS.md` under "UI and styling". If the implementation has to differ, update it there in the same pull request.

## Steps

- [x] **Step 1: Gallery hook**

  Tests first: `useProgressiveGallery(imageCount)` returns `{ currentIndex, isLoaded, goTo, next, previous }`. It keeps the set of loaded indexes, not a single "loaded up to" number, so a jump does not download the images it skips.
  - It starts with `currentIndex: 0` and images 0 and 1 loaded, or only 0 when there is a single image.
  - `goTo(3)` loads 3 and 4, not 2.
  - `goTo(1)` after that keeps 3 and 4 loaded.
  - `next` stops at the last image and `previous` at 0.
  - Nothing past `imageCount - 1` is loaded.

- [x] **Step 2: Gallery component**

  - A horizontal track with `overflow-hidden` and `translateX(-currentIndex * 100%)`, with a transition.
  - Arrows from `sm`; touch swipe with pointer events and a 50 px threshold.
  - Dots as buttons with `aria-label="Image 3 of 5"` and `aria-current`.
  - Every slide is `aspect-square`, so the box never changes size.

  Tests:
  - At first only 2 `<img>` exist, and the others are placeholders.
  - After "next" there are 3.
  - Clicking dot 5 renders images 5 and 6.
  - The main image has `fetchpriority="high"`.
  - Arrow keys move the gallery when it has focus.

- [x] **Step 3: Quantity selector**

  - Minus and plus buttons around a number. The range is from 1 to `min(stock, 10)`, the same maximum as the contract.
  - Both buttons are disabled at the limits.
  - With 0 stock, the selector and the pay button are disabled, and the page shows "Out of stock".
  - This check only helps the user; the backend checks again.

- [x] **Step 4: Product page**

  `fetchProduct(productId)` on mount.
  - `PRODUCT_NOT_FOUND` shows "Product not found" with a link to the list.
  - Layout:
    - at 375 px, gallery on top, then the info, and a sticky bottom bar with the quantity and the button;
    - from `md`, two columns.
  - "Pay with credit card" dispatches `startCheckout({ productId, quantity })`, which sets `step: 'form'`. The modal comes in [04](04-checkout-modal.md); for now, test the dispatched action.

- [x] **Step 5: Tests**

  Loading, success, not found, out of stock, the quantity limits, and the button dispatching `startCheckout` with the chosen quantity.

- [x] **Step 6: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`. Check the page at 375 × 667 and 1280 px. Watch the browser's network panel: only 2 image requests on entry, and one more per swipe.

  Commits:
  - `feat(frontend): add progressive gallery hook and component`
  - `feat(frontend): add product page with quantity selector`

## Risk tests

- On entry, only the main and second images are requested.
- The quantity can never go above the stock shown or above 10.

## Done when

- [x] The network panel confirms the gallery rule.
- [x] No horizontal scroll at 375 px; the sticky bar does not cover content.
- [x] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [x] The gateway's name does not appear in the repo.
