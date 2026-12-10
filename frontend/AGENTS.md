# AGENTS.md — frontend

Guidelines for AI coding agents (and humans) working on the frontend in `frontend/`. Read this file before planning or writing code. If a rule here conflicts with the requirements, the requirements win: fix this file in the same pull request.

## Project

Mobile-first SPA where a customer buys a product with a credit card through an external payment gateway (sandbox only). The backend API creates the transaction, charges the card token and updates the stock. The frontend shows the product, collects card and delivery data, tokenizes the card, shows the summary and the result.

The checkout flow is:

0. Product list
1. Product page
2. Credit card and delivery info (modal)
3. Summary (in a backdrop)
4. Final status
5. Back to the product page with the stock updated

| Source of truth | Path |
|---|---|
| Requirements and evaluation rubric | [../application_requeriments.md](../application_requeriments.md) (moves to `docs/requirements.md` in phase 0) |
| Work plan: one file per task, frontend use cases FE-01 to FE-07 | [../docs/plans/frontend/](../docs/plans/frontend/README.md) |
| API contract shared with the backend | [../docs/plans/api-contract.md](../docs/plans/api-contract.md) |
| Card data rules and checklist | [docs/card-data-security.md](docs/card-data-security.md) |

Before you implement a use case, find its task file in `docs/plans/frontend/` and the endpoints it consumes in the API contract. Code only against the contract, never against the current backend code: the two projects are built independently.

## Hard rules

These come from the requirements. Breaking any of them fails the evaluation.

1. **Never write the payment gateway company's name** anywhere: code, comments, docs, commits, branch names or test data. Call it "payment gateway" (`paymentGatewayClient`, `payment-gateway`).
2. **No secrets in the frontend.** Every `VITE_*` variable ends up in the bundle. The only allowed variables are our API URL (`VITE_API_URL`) and the gateway's sandbox base URL. The public key, acceptance tokens and fees come from the backend at runtime (`GET /checkout/config`), not from env vars. Only `.env.example` is versioned, with placeholder values.
3. **Card data never reaches the backend and is never stored.** The browser tokenizes the card with the gateway's public key and sends only the token to our API. Follow [docs/card-data-security.md](docs/card-data-security.md).
4. **The frontend never decides amounts.** It displays the product price, fees and total returned by the backend. Request bodies sent to our API never include a price, fee or total.
5. **Redux is mandatory**, following the Flux architecture.
6. **Jest is the only test runner**, with a global coverage threshold of **80 %** (lines, branches, functions, statements). Never lower the threshold or exclude real code from coverage to make it pass.
7. **The app must recover the customer's progress after a page refresh.** What is persisted and what is not is defined in [State management](#state-management-redux-toolkit-flux).
8. **Use only the stack listed below.** Do not add another framework, component library, test runner, state library or schema library without updating this file and the plan.

## Stack

- React 19, TypeScript 7, Vite.
- Tailwind CSS 4 and shadcn/ui (preset `radix-nova`: Radix primitives, Lucide icons).
- Redux Toolkit and React Redux.
- React Router (`react-router`) for the product list and product page URLs. It is added in frontend task 01.
- `jose`, only to build the encrypted card payload (JWE) for the gateway's tokenization. It is added in frontend task 05.
- Jest + Testing Library (`babel-jest`).
- Oxlint.
- Deployment: S3 and CloudFront, defined with AWS CDK in `../infra/`.

## Commands

Run them from `frontend/`. Requires Node 26 and npm 11.

| Task | Command |
|---|---|
| Install | `npm ci` |
| Dev server | `npm run dev` |
| Unit tests | `npm test` |
| Coverage (fails below 80 %) | `npm run test:cov` |
| Type check | `npm run typecheck` |
| Lint | `npm run lint` |
| Build | `npm run build` |
| Add a shadcn component | `npx shadcn@latest add <name>` |

TypeScript 7 has no JS compiler API. Jest transforms code with `babel-jest` (`babel.config.cjs`, used only by Jest), and `tsc -b` checks the types, including the tests through `tsconfig.test.json`. Do not add `ts-jest` or `@swc/jest`.

## Folder structure

```text
src/
  app/             store setup, typed hooks, root providers, router
  features/<name>/ slice, selectors, thunks, components and tests of one feature
                   (products, checkout, transaction)
  components/ui/   shadcn/ui components (generated, owned and tested by us)
  components/      shared presentational components
  services/        HTTP clients: backend API and gateway tokenization; API types,
                   type guards and contract fixtures
  lib/             pure helpers: cn, card validation, formatting
dev/               fixtures server for manual checks without the backend
```

Import from `src` with the `@/` alias, for example `import { Button } from '@/components/ui/button'`.

## State management (Redux Toolkit, Flux)

- The store is the single source of truth for app state. Components dispatch actions, side effects live in thunks, and reducers stay pure.
- Use `createSlice` and `createAsyncThunk`, with the typed `useAppDispatch` and `useAppSelector` hooks. Use memoized selectors for derived data.
- Model async state explicitly (`idle | loading | succeeded | failed`). Store errors as serializable data (`{ code, message }`), never as `Error` objects.
- Persist to `localStorage` only these values, listed one by one in a whitelist (never with a blacklist):
  - The current checkout step.
  - The selected product ID and quantity.
  - The customer ID returned by `POST /customers`, and the customer and delivery data (kept for the next purchase).
  - The backend transaction ID and its last known status.
  - The `Idempotency-Key` of the current payment.
- Validate what is read from `localStorage` with a type guard and a version number, and discard it if it does not match.
- **Never put card fields or the card token in Redux or in `localStorage`/`sessionStorage`.**
  - Card fields stay in the local state of the form component and are cleared as soon as tokenization ends, whether it succeeded or failed.
  - The token lives only in an in-memory vault (module scope, injected into thunks as an extra argument) until `POST /transactions` uses it, and is cleared right after.
  - After a refresh before paying, the customer types the card again.
- If the page is refreshed while a transaction is not final, resume polling with the stored transaction ID. Never create a second payment.
- Polling interval and attempt limit are constants in one place (`POLL_INTERVAL_MS`, `POLL_MAX_ATTEMPTS`; default 3 s and 20 attempts unless the plan says otherwise). When the limit is reached, show "processing" with a button to check again; do not mark the transaction as failed.
- Document the store structure in `README.md` whenever a slice changes.

## Checkout rules

- Card validation:
  - Accept only VISA and MasterCard. Detect the brand from the number, show its logo, and reject any other brand with a clear message.
  - Luhn check on the number.
  - Expiration date `MM/YY`: valid until the last day of that month.
  - CVC of exactly 3 digits.
  - Card holder name is required.
- Tests, fixtures and examples use only well-known fake card numbers that pass Luhn (for example `4242 4242 4242 4242` VISA, `5555 5555 5555 4444` MasterCard). Never use a real card number, and never relax the validation to make a test pass.
- Payment flow. The step-by-step details are in [docs/card-data-security.md](docs/card-data-security.md):
  1. When the modal opens, get the public key, the acceptance tokens with their terms links and the fees from our backend (`GET /checkout/config`).
  2. On modal submit, register the customer (`POST /customers`), then encrypt the card data with the tokenization key from `GET /checkout/config` and request a single-use token from the gateway, using the public key (FE-04).
  3. The summary (FE-05) shows the backend's quote (`GET /products/:id/quote`). The customer must accept both terms (checkboxes with their links) before paying.
  4. Pay with a single `POST /transactions` that carries the card token, the acceptance tokens and the `Idempotency-Key` (FE-06). Then poll `GET /transactions/:id`.
- Prevent double payment in three places:
  - Disable the pay button while a request is in flight.
  - The pay thunk does nothing if a payment is already in progress or a transaction is not yet final.
  - Every attempt sends the same `Idempotency-Key`, generated when the summary opens and persisted, so a retry after a network error or a refresh never creates a second transaction.
- Show the summary with product amount, base fee, delivery fee and total, exactly as the backend returns them, in a backdrop component.

## UI and styling

- Use shadcn/ui components and Tailwind utility classes. Do not add other component libraries, CSS modules or CSS-in-JS. Theme tokens live in `src/index.css`.
- Use `cn()` from `@/lib/utils` to merge classes.
- Design mobile first. The smallest target is the iPhone SE (2020), 375 × 667 CSS px (750 × 1334 physical). Write the base styles for that size, then add `sm:`/`md:`/`lg:` breakpoints for larger screens.
- Use flexbox or grid. Nothing may overflow or get cut off: no horizontal scroll at 375 px. Modals and the backdrop must fit the screen and scroll inside when their content is taller.
- Images:
  - Always set `width`, `height` and `alt` to avoid layout shift.
  - Product list thumbnails use `loading="lazy"` and `decoding="async"`.
  - The product page gallery downloads only what is needed:
    - on entry, the main image (with `fetchPriority="high"`) and the second one;
    - moving to image `i` also loads image `i + 1`, and images already loaded stay loaded;
    - every other slide is a placeholder of the same size, so the layout never shifts.

    This is controlled by state (`useProgressiveGallery`), not by `loading="lazy"`, because browsers treat horizontal carousels differently.
  - Static images bundled with the app (logos, icons) are SVG or WebP. Product images use the URLs returned by the API.
- Accessibility:
  - Use semantic elements and a visible label for every input.
  - Mark decorative icons with `aria-hidden`.
  - Card inputs use the right `autocomplete`: `cc-name`, `cc-number`, `cc-csc`, and `cc-exp` for a single `MM/YY` field (or `cc-exp-month` and `cc-exp-year` for two fields).
  - Use `inputMode="numeric"` on the number, expiration and CVC fields.
- Security:
  - No `dangerouslySetInnerHTML` with user data.
  - No third-party scripts on the checkout screens.
  - Never log card fields, the card token or the tokenization request or response, with `console` or any other logger.

## Code standards

- TypeScript in strict mode. Do not use `any`: use `unknown` and narrow it. Do not use non-null assertions (`!`) unless the value is guaranteed, and say why in a comment.
- Code, identifiers, comments, docs and commit messages are in **English**. Plans may be in Spanish.
- Function components only.
- File names:
  - Components: PascalCase (`ProductCard.tsx`).
  - Hooks: `useSomething.ts`.
  - Slices: `<feature>Slice.ts`.
  - Everything else: camelCase (`cardValidation.ts`).
  - Exception: files in `components/ui/` keep shadcn's kebab-case names (`button.tsx`).
- Use descriptive names and no abbreviations. Put the unit in money and time names: `totalInCents`, `pollIntervalMs`.
- Split a component when it passes about 150 lines or mixes data fetching with markup. Move logic into hooks, selectors or pure helpers in `lib/`, so it can be tested without rendering.
- Comments explain *why*, not *what*. Do not leave commented-out code, stray `console.log` or TODOs without an FE-xx ID.
- Validate data at the boundaries (API responses, gateway responses and anything read from `localStorage`) with hand-written type guards in `services/` or `lib/`. Discard stored state that fails validation instead of using it.
- Format: 2 spaces, single quotes, semicolons and trailing commas. There is no formatter configured, so match this by hand. Files in `components/ui/` keep the format shadcn generates.

## Testing

- Use test-driven development: write the failing test, watch it fail for the right reason, then implement.
- Tests are `*.test.ts` or `*.test.tsx`, next to the file they test.
- Components:
  - Use Testing Library.
  - Query by role or label, not by class or test ID.
  - Simulate interactions with `@testing-library/user-event`.
- Test reducers, selectors and thunks with a mocked API. Never call the real backend or gateway.
- Generated shadcn components count for coverage: test every variant and prop that the app uses.
- Risks that need a test here, with the expected behavior:
  - Refresh while a payment is `PENDING`: polling resumes and no second payment request is sent.
  - Double click on pay: only one payment request is sent.
  - Polling reaches its attempt limit: the UI shows "processing" with a check-again button, and the transaction is not marked as failed.
  - The persisted state never contains card fields or the token.
  - The card form is cleared after tokenization.
  - The request to the backend contains the token but no card fields and no amounts.

## Git workflow

- Branch from `develop` and name the branch `<type>/<short-kebab-description>`, for example `feat/fe-02-card-modal`. Use one branch per use case.
- Merge into `develop` through a pull request.
- Use [Conventional Commits](https://www.conventionalcommits.org/) with the `frontend` scope: `feat(frontend): ...`, `test(frontend): ...`, `fix(frontend): ...`.
- Make one commit per logical step (for example a validator and its tests), and leave tests passing at every commit. The evaluation looks for continuous progress.
- Never commit `.env`, `coverage/`, `dist/` or `node_modules/`.

## Definition of done

A task is done only when:

- [ ] It matches its FE-xx use case and plan, and the plan checkboxes are updated.
- [ ] `npm run lint`, `npm run build` and `npm run test:cov` pass (≥ 80 %).
- [ ] The screens it touches were checked in the browser at 375 × 667 and at a desktop width (1280 px or more): no horizontal scroll, nothing cut off.
- [ ] The gateway's name does not appear in the repo. The name is left out of this file on purpose: if you know it, run `git grep -i <name>`; if not, ask the user to run it.
- [ ] No secrets or card data appear in code, logs or storage.
- [ ] `README.md` is updated when the change affects it: folder structure, Redux store structure, env vars, coverage results.
- [ ] The change is committed with a conventional message on its own branch, ready for a pull request to `develop`.
