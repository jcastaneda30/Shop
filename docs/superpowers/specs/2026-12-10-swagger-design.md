# Public Swagger docs for the backend

**Status:** approved (2026-12-10). Small change.

## Intent

The requirements ask for a public Swagger URL, so anyone reviewing the project can read and try the API. Plan [13](../../plans/backend/13-quality-and-security.md), step 2, already settled the main points; this records how they are built.

## Goals

- Swagger UI at `/docs` and the OpenAPI JSON at `/docs-json`, public in production too (`https://api.shop.jaider.dev/docs`).
- Every route with its tag, request DTO, response DTO and each error status with its code from [api-contract.md](../../plans/api-contract.md).
- The `Idempotency-Key` header on `POST /transactions`.

## Non-goals

- Rate limiting in the backend: API Gateway throttles, so `429 RATE_LIMITED` is not documented as a backend response.
- `POST /payment-events`: it goes from API Gateway straight to SQS and never reaches the backend.

## Approaches

- **Explicit `@ApiProperty` on every DTO (chosen).** More lines, but what Jest loads is what the docs show, so a unit test can check the generated document.
- Nest CLI Swagger plugin: fewer lines, but it only runs in `nest build`; Jest would see a document without the DTO properties unless ts-jest also ran the plugin transformer.

## Design

- `setupSwagger(app)`, called from `configureApp`, builds the document and serves it at `/docs`.
- Helmet keeps its strict CSP everywhere except `/docs`, where the Swagger UI's inline script and styles are allowed.
- An error schema documents the common error body (`code`, `message`, optional `details`).
- Tests: the generated document lists every route, the `Idempotency-Key` header and the error responses; the strict CSP still applies outside `/docs`.
- README: links to the local and public URLs.

## Left to the builder

The wording of summaries and descriptions, and the decorator helpers used to avoid repetition.
