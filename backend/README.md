# Backend

REST API for the Shop checkout: products, stock, customers, transactions and deliveries.

- **Stack:** TypeScript, NestJS, PostgreSQL, Jest
- **Architecture:** Hexagonal (Ports & Adapters) with Railway Oriented Programming for use cases

## Data model

PostgreSQL schema with the tables `customer`, `address`, `product`, `product_image`, `transaction` and `delivery`. Stock is reserved while a transaction is `PENDING` and returned if the payment fails or expires.

- Diagram, tables, enums and business rules: [docs/database/README.md](docs/database/README.md)
- Schema source ([dbdiagram.io](https://dbdiagram.io)): [docs/database/schema.dbml](docs/database/schema.dbml)

> Project not initialized yet. Setup, scripts, environment variables and test coverage will be documented here.
