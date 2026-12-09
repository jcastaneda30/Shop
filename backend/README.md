# Backend

REST API for the Shop checkout: products, stock, customers, transactions and deliveries.

- **Stack:** TypeScript, NestJS 12, PostgreSQL, Jest
- **Architecture:** Hexagonal (Ports & Adapters) with Railway Oriented Programming for use cases

## Requirements

- Node.js 26 (npm 11)

## Getting started

```bash
cp .env.example .env
npm ci
npm run start:dev
```

The API listens on `PORT` (default `3000`). `GET /health` returns `{ "status": "ok" }`.

## Scripts

| Script | Description |
|---|---|
| `npm run start:dev` | Start in watch mode |
| `npm run build` | Compile to `dist/` |
| `npm run start:prod` | Run the compiled app |
| `npm run lint` | ESLint + Prettier |
| `npm test` | Unit tests (`src/**/*.spec.ts`) |
| `npm run test:cov` | Unit tests with coverage; fails below 80 % (lines, branches, functions, statements) |
| `npm run test:e2e` | End-to-end tests (`test/**/*.e2e-spec.ts`) |

> NestJS 12 ships as ES modules only, while this project compiles to CommonJS. Node loads them through `require(esm)`, and Jest does the same only when Node runs with `--experimental-vm-modules`, so the test scripts start Jest through `node` with that flag. Use the npm scripts instead of calling `jest` directly.

## Data model

PostgreSQL schema with the tables `customer`, `address`, `product`, `product_image`, `transaction` and `delivery`. Stock is reserved while a transaction is `PENDING` and returned if the payment fails or expires.

- Diagram, tables, enums and business rules: [docs/database/README.md](docs/database/README.md)
- Schema source ([dbdiagram.io](https://dbdiagram.io)): [docs/database/schema.dbml](docs/database/schema.dbml)
