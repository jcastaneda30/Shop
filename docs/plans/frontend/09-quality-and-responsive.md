# Frontend 09 — Quality, responsive and documentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Check every screen on small and large screens and in several browsers, fix what is cut off or overflows, review accessibility, raise coverage where needed, and complete the README.

**Use case:** none.

**Requirements covered:**
- "Mobile oriented web app: responsive for multiple screen sizes, focused on mobile design. Minimum screen size reference: iPhone SE (2020)."
- "UI interactions must work properly and fit into UI boundaries."
- "Images must render fast."
- "Unit tests are mandatory: more than 80% coverage (add the results in README.md)."
- Documentation: "Folder Architecture", "State management", "Test coverage results".
- Bonus: "Fully responsive and working across browsers", "CSS skills", "Clean code".

**Branch:** `chore/fe-quality-and-responsive` · **Depends on:** [08](08-final-status-and-recovery.md).

## Contract

No change.

## Steps

- [ ] **Step 1: Screen check matrix**

  Check every screen (list, product, modal, summary, paying, each result) at:
  - 375 × 667 (iPhone SE);
  - 390 × 844;
  - 768 × 1024;
  - 1280 × 800;
  - 1920 × 1080.

  At each size: no horizontal scroll, nothing cut off, every button reachable, and the modal and backdrop scroll inside.

  Record the matrix in the PR with a screenshot per screen at 375 and 1280.

- [ ] **Step 2: Browsers**

  Run the full flow on:
  - Chrome;
  - Firefox;
  - Safari or WebKit (iOS Simulator, or Playwright's WebKit opened by hand);
  - Edge.

  Note any difference and fix it.

- [ ] **Step 3: Images**

  Run Lighthouse (mobile) on the list and the product page. Check:
  - no layout shift from images (CLS < 0.1);
  - the main product image is the LCP element and has `fetchpriority="high"`;
  - the list thumbnails are lazy.

  Record the scores in the README.

- [ ] **Step 4: Accessibility**

  - Keyboard-only run of the full flow.
  - Visible focus everywhere.
  - Labels on every input.
  - Color contrast AA.
  - Lighthouse accessibility ≥ 95.

  Fix what fails.

- [ ] **Step 5: Code review pass**

  - Components over ~150 lines are split.
  - No `any`.
  - No stray `console`.
  - No TODO without an FE ID.
  - Every slice and thunk is tested.

- [ ] **Step 6: Coverage**

  Run: `npm run test:cov`. Expected: ≥ 80 % in all four metrics. Raise it with real tests where it is low, never by excluding code.

- [ ] **Step 7: README**

  `frontend/README.md` sections:
  - Overview and stack.
  - Getting started, env vars, scripts.
  - Running against the fixtures server.
  - **Folder structure.**
  - **Checkout flow:** the steps table.
  - **State management:** the store tree, what is persisted and what never is (card data, token), and the recovery table from [08](08-final-status-and-recovery.md).
  - **Card data security:** link to `docs/card-data-security.md`.
  - **Responsive and browsers:** the matrix.
  - **Performance:** Lighthouse scores.
  - **Test coverage:** the summary table and the date.

- [ ] **Step 8: Verify and commit**

  Run: `npm run lint && npm run typecheck && npm run build && npm run test:cov`.

  Commits:
  - `fix(frontend): <each responsive or accessibility fix>`
  - `docs(frontend): document architecture, state, coverage and checks`

## Done when

- [ ] Every screen passes the matrix at 375 × 667 and 1280 px, in the four browsers.
- [ ] The README has the folder structure, the Redux store structure and the coverage results.
- [ ] `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
