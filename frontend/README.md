# Frontend

Mobile-oriented SPA for the Shop checkout: product page, credit card and delivery info, summary, final status.

- **Stack:** TypeScript, React 19, Vite, Tailwind CSS 4, shadcn/ui (Radix, Lucide icons), Redux, Jest + Testing Library
- **Architecture:** Flux (Redux) with state recovery after page refresh
- **Live:** <https://shop.jaider.dev>

## Contents

- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Folder structure](#folder-structure)
- [State management](#state-management)
- [Security](#security)
- [Test coverage](#test-coverage)
- [Deployment](#deployment)

## Requirements

- Node.js 26 (npm 11)

## Getting started

```bash
cp .env.example .env
npm ci
npm run dev
```

| Variable | Description |
|---|---|
| `VITE_API_URL` | Base URL of the backend API (default `http://localhost:3000`) |
| `VITE_PAYMENT_GATEWAY_URL` | Base URL of the payment gateway sandbox used to tokenize the card (placeholder in `.env.example`) |

Only variables prefixed with `VITE_` reach the browser bundle, so they must never hold secrets.

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check (`tsc -b`) and build to `dist/` |
| `npm run typecheck` | Type-check the app, the tests and the Vite config |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Oxlint |
| `npm test` | Unit tests (`src/**/*.test.tsx`) |
| `npm run test:cov` | Unit tests with coverage; fails below 80 % (lines, branches, functions, statements) |

> The project uses TypeScript 7, which no longer exposes the JavaScript compiler API that `ts-jest` needs. Jest transforms TypeScript with `babel-jest` (`babel.config.cjs`, used only by Jest) and type checking is done by `tsc -b`, which includes the test files through `tsconfig.test.json`.

## UI components

shadcn/ui is configured in `components.json` (style `radix-nova`, CSS variables, alias `@/` → `src/`). Add components with:

```bash
npx shadcn@latest add dialog
```

Generated components live in `src/components/ui/` and are owned by this repo: they are tested and covered like any other code.

## Folder structure

```text
src/
  app/                 store, typed hooks, root providers, router and layout
    persistence/       whitelist persisted to localStorage, validated on load
  features/
    checkout/          checkout slice, thunks, modal, form hook and field groups
    products/          product list and product page
  components/ui/       shadcn/ui components
  services/            API client, API types, response guards and contract fixtures
  components/          shared presentational components (FormField, CardBrandLogo)
  lib/                 shared helpers (cn, money, card and form validation)
  App.tsx              store provider and router
  main.tsx             entry point: creates the API client, the store and the router
  index.css            Tailwind and theme tokens
test/                  Jest stubs (static files)
```

## State management

Redux Toolkit, following Flux: components dispatch actions, side effects live in thunks, reducers are pure. Thunks receive their dependencies through the thunk extra argument (`{ api, cardTokenVault, paymentGateway }`), so tests inject fakes.

### Store tree

```text
checkout
  step             'idle' | 'form' | 'summary' | 'paying' | 'result'
  productId        product being bought
  quantity         units being bought
  customerId       id returned by POST /customers
  customer         { fullName, email, phone } as typed in the form
  shippingAddress  { recipientName, recipientPhone, addressLine1, addressLine2,
                     city, region, postalCode, country } as typed in the form
  transaction      { id, status } of the current payment
  idempotencyKey   Idempotency-Key of the current payment
  registration     { status, error } of POST /customers (not persisted)
  registeredCustomer  the customer data the backend already has, to skip a second POST (not persisted)
  config           { status, data, error } of GET /checkout/config (not persisted)
  tokenization     { status, error, card: { brand, lastFour } } (not persisted; never the card or the token)
  payment          { status, error } of POST /transactions (not persisted)
  polling          { attempts, exhausted, requestId } of GET /transactions/:id (not persisted)
  cardReentryRequired  true after a refresh dropped the in-memory token (not persisted)
```

### What is persisted

The `checkout` slice shown above, except `registration`, `registeredCustomer`, `config`, `tokenization`, `payment`, `polling` and `cardReentryRequired`, is written to `localStorage['shop:v1']` as `{ version: 1, checkout }`, at most every 500 ms. Fields are copied one by one from a whitelist, so a field added later is not persisted unless it is added to the whitelist on purpose.

| Data | Persisted | Why |
|---|---|---|
| Step, product and quantity | Yes | Resume the checkout where it was after a refresh |
| Customer ID, customer and shipping data | Yes | Refill the form, also for the next purchase |
| Transaction ID and status, idempotency key | Yes | Resume polling after a refresh and never pay twice |
| Card fields, card token | **Never** | See [docs/card-data-security.md](docs/card-data-security.md) |

On load, the stored value is checked with a type guard and its version. Anything missing, corrupted or from another version is discarded and the app starts clean.

## Security

- Card data handling and pending checklist: [docs/card-data-security.md](docs/card-data-security.md)

## Test coverage

`npm run test:cov`, 2026-12-10. The build fails below 80 % on any of the four metrics.

| Statements | Branches | Functions | Lines | Suites | Tests |
|---|---|---|---|---|---|
| 98.46 % | 95.14 % | 99.09 % | 99.07 % | 47 | 431 |

What the tests cover:
- **Slices and thunks:** every checkout step, with the API, the payment gateway and the card token vault replaced by fakes through the thunk extra argument.
- **Components:** rendered with Testing Library and used as a customer would: product list, search and paging, product page and gallery, the checkout modal and its validation, the summary backdrop, the payment progress and the result, approved or declined.
- **The full flow:** `checkoutFlow.test.tsx` goes from the product list to a paid purchase and back to the product with the stock refreshed.
- **Refresh recovery:** the persisted whitelist, a corrupted or old `localStorage` value, and polling resuming after a refresh.
- **Card validation:** Luhn, expiry, CVC, holder, and VISA and MasterCard detection.

## Deployment

The build (`npm run build`) is a static SPA. GitHub Actions builds it with `VITE_API_URL=https://api.shop.jaider.dev` and the CDK `ShopFrontendStack` publishes it to a private S3 bucket behind CloudFront on `shop.jaider.dev`, with security headers and a CSP. See [../infra/README.md](../infra/README.md) and the architecture diagram in the [root README](../README.md#architecture).
