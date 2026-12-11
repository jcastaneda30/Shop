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
| `VITE_PAYMENT_GATEWAY_URL` | Base URL of the payment gateway sandbox used to tokenize the card (placeholder in `.env.example`) |

Only variables prefixed with `VITE_` reach the browser bundle, so they must never hold secrets.

## Running against fixtures

The fixtures server answers every endpoint of the [API contract](../docs/plans/api-contract.md) from the contract fixtures, so every screen can be checked in the browser without the backend. It is a development tool (`dev/fixtures-server.mjs`, Node only, no dependencies): it is not part of the bundle or of the coverage.

```bash
npm run dev:fixtures
# in another terminal
VITE_API_URL=http://localhost:3001 VITE_PAYMENT_GATEWAY_URL=http://localhost:3001/gateway npm run dev
```

`GET /checkout/config` also returns `tokenizationKey`: by default the imitation's own RSA public key, so the card form works offline.

To check the card tokenization against the payment gateway's real sandbox, start the fixtures server with the sandbox public key and API URL, and point the app at the same URL. At startup the server fetches the tokenization key once (`GET <sandbox API URL>/tokens/keys/tokenization`, with the public key as Bearer) and serves it in the config, as the backend does, because the browser cannot read that endpoint. Both values come from the test instructions, never from the repo:

```bash
FIXTURES_GATEWAY_PUBLIC_KEY=<sandbox public key> FIXTURES_GATEWAY_URL=<sandbox API URL> npm run dev:fixtures
# in another terminal
VITE_API_URL=http://localhost:3001 VITE_PAYMENT_GATEWAY_URL=<sandbox API URL> npm run dev
```

Scripted behavior:

| Case | Behavior |
|---|---|
| Catalog | 20 products in two pages; "Vintage Camera" has no stock, "Desk Lamp" has no images, "Wireless Headphones" has 6 images |
| Quantity above 5, or above the stock | `409 INSUFFICIENT_STOCK` on the quote and on `POST /transactions` |
| `POST /transactions` | `201 PENDING`; the same `Idempotency-Key` returns `200` with the same transaction |
| `GET /transactions/:id` | Final on the 3rd call: `APPROVED`, or `DECLINED` for a card ending in `1111` |
| `/gateway/*` | Imitates the payment gateway's tokenization: serves an RSA key and returns a token for an encrypted VISA or MasterCard |

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run dev:fixtures` | Start the fixtures server on port 3001 |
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

> Pending: results will be added here as the checkout is implemented.
