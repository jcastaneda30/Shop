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
  components/ui/   shadcn/ui components
  lib/             shared helpers (cn)
  App.tsx          root component
  main.tsx         entry point
  index.css        Tailwind and theme tokens
test/              Jest stubs (static files)
```

## Security

- Card data handling and pending checklist: [docs/card-data-security.md](docs/card-data-security.md)

## Test coverage

> Pending: results will be added here as the checkout is implemented.
