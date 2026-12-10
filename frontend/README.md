# Frontend

Mobile-oriented SPA for the Shop checkout: product page, credit card and delivery info, summary, final status.

- **Stack:** TypeScript, React 19, Vite, Tailwind CSS 4, shadcn/ui (Radix, Lucide icons), Redux, Jest + Testing Library
- **Architecture:** Flux (Redux) with state recovery after page refresh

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
    checkout/          checkout slice (and, later, thunks and components)
    products/          product list and product page
  components/ui/       shadcn/ui components
  services/            API client, API types, response guards and contract fixtures
  lib/                 shared helpers (cn)
  App.tsx              store provider and router
  main.tsx             entry point: creates the API client, the store and the router
  index.css            Tailwind and theme tokens
test/                  Jest stubs (static files)
```

## State management

Redux Toolkit, following Flux: components dispatch actions, side effects live in thunks, reducers are pure. Thunks receive their dependencies through the thunk extra argument (`{ api, cardTokenVault }`), so tests inject fakes.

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
```

### What is persisted

The whole `checkout` slice shown above is written to `localStorage['shop:v1']` as `{ version: 1, checkout }`, at most every 500 ms. Fields are copied one by one from a whitelist, so a field added later is not persisted unless it is added to the whitelist on purpose.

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

> Pending: results will be added here as the checkout is implemented.
