# API contract

This is the only coupling between the backend and frontend tracks. The backend implements it and checks it in e2e tests. The frontend codes against it and mocks it in unit tests with fixtures copied from the examples below.

If an endpoint has to change, change this file first, in its own pull request, and then update both tracks.

## Conventions

- Base URL: `VITE_API_URL` in the frontend. The API has no global prefix (`/products`, not `/api/products`).
- JSON in camelCase. Money is an integer in cents with the unit in the name (`totalInCents`). Currency is always `COP`.
- IDs are UUID v4. A path ID that is not a UUID returns `400 VALIDATION_ERROR`.
- Dates are ISO 8601 strings in UTC (`2026-12-10T15:04:05.000Z`).
- Unknown body fields are rejected with `400 VALIDATION_ERROR`, so the API never accepts prices, fees or totals.
- `GET` reads and `POST` creates. `201` means something was created. `200` means something was read, updated, or replayed by idempotency.
- Every error uses one shape:

```json
{
  "statusCode": 409,
  "code": "INSUFFICIENT_STOCK",
  "message": "Only 2 units are available.",
  "details": { "availableStock": 2 }
}
```

`details` is optional. `message` is meant for logs and developers; the frontend picks its own text from `code`.

## DTOs and validation (backend)

Every request body, query string and header the API reads goes through a DTO class with `class-validator` decorators. Every response goes through a response DTO. They live in `<feature>/infrastructure/http/dto/`.

- The global `ValidationPipe` runs with `whitelist: true`, `forbidNonWhitelisted: true` and `transform: true`. A failure returns `400 VALIDATION_ERROR`, with the failing fields in `details.fields`, before the use case runs.
- Nested objects use `@ValidateNested()` together with `@Type(() => NestedDto)`. Without `@Type`, the nested object is not validated.
- Path IDs use `ParseUUIDPipe` (version 4). The `Idempotency-Key` header is read by a custom decorator and checked as a UUID v4 by a pipe.
- Validation happens on two levels:
  1. **The DTO checks shape:** types, formats, lengths and ranges.
  2. **The domain checks business rules:** stock, active product, final status. A rule that fails returns `err({ code })` on the failure track.
- The controller maps the request DTO to the use case input, and the use case output to the response DTO. DTOs never enter `application/` or `domain/`, and entities and Prisma records are never returned as they are.

| Endpoint | Request DTO | Response DTO |
|---|---|---|
| `GET /products` | `ListProductsQueryDto` | `ProductListResponseDto` (items: `ProductSummaryResponseDto`) |
| `GET /products/:id` | `ParseUUIDPipe` | `ProductResponseDto` (images: `ImageResponseDto`) |
| `GET /products/:id/quote` | `ParseUUIDPipe`, `QuoteQueryDto` | `QuoteResponseDto` |
| `GET /checkout/config` | — | `CheckoutConfigResponseDto` |
| `POST /customers` | `CreateCustomerRequestDto` | `CustomerResponseDto` |
| `GET /customers/:id` | `ParseUUIDPipe` | `CustomerResponseDto` |
| `POST /transactions` | `CreateTransactionRequestDto` (with `ShippingAddressDto` and `PaymentDto`), `Idempotency-Key` header | `TransactionResponseDto` |
| `GET /transactions/:id` | `ParseUUIDPipe` | `TransactionResponseDto` |
| `GET /transactions/:id/delivery`, `GET /deliveries/:id` | `ParseUUIDPipe` | `DeliveryResponseDto` |

Response DTOs are also annotated for Swagger (`@ApiProperty`), so the public Swagger shows the same contract as this file.

The frontend mirrors these shapes as TypeScript types in `src/services/` and checks every response with a hand-written type guard.

## Error codes

| Code | Status | Meaning |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Invalid body, query, header or path parameter. `details.fields` lists the fields |
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | `POST /transactions` without a valid `Idempotency-Key` header |
| `PRODUCT_NOT_FOUND` | 404 | The product does not exist or is not active |
| `CUSTOMER_NOT_FOUND` | 404 | |
| `TRANSACTION_NOT_FOUND` | 404 | |
| `DELIVERY_NOT_FOUND` | 404 | The delivery does not exist, or the transaction is not approved |
| `INSUFFICIENT_STOCK` | 409 | Not enough units. `details.availableStock` |
| `IDEMPOTENCY_KEY_REUSED` | 409 | The same `Idempotency-Key` was sent with a different body. `details.transactionId` is the existing transaction |
| `RATE_LIMITED` | 429 | Too many requests |
| `PAYMENT_GATEWAY_UNAVAILABLE` | 502 | The payment gateway did not answer (only for `GET /checkout/config`) |
| `INTERNAL_ERROR` | 500 | Unexpected error. No details are leaked |

## How the validations in the requirements are covered

| Requirement | Where | Result |
|---|---|---|
| Product exists | `GET /products/:id`, quote, `POST /transactions` | `404 PRODUCT_NOT_FOUND`. An inactive product counts as missing |
| Availability before buying | Quote, when the summary opens | `409 INSUFFICIENT_STOCK` |
| Availability again right before payment | `POST /transactions` reserves the stock atomically **before** calling the gateway | `409 INSUFFICIENT_STOCK`. No transaction is created and the gateway is not called |
| Amounts calculated in the backend | All amounts come from the product price and the configured fees; amount fields in a body are rejected by the DTO | `400 VALIDATION_ERROR` |
| Non-existent IDs | Products, customers, transactions, deliveries | `404` with the matching code |
| Malformed IDs | Every path parameter | `400 VALIDATION_ERROR` |
| Duplicated payments | `Idempotency-Key` (a replay returns the stored transaction), one unique `external_payment_id` per transaction, and a unique `reference` at the gateway | `200` with the existing transaction, or `409 IDEMPOTENCY_KEY_REUSED` |
| Transactions already finalized | No endpoint changes an existing transaction. Internally, finalizing returns `TRANSACTION_ALREADY_FINALIZED`, and sync and events treat it as a no-op. A final transaction is never synced with the gateway again | At most one delivery is created |
| Stock of failed transactions | The stock release job (UC-12) runs every second. It returns the stock of every `DECLINED`, `VOIDED` or `ERROR` transaction exactly once, marking `stock_released_at` in the same database transaction | The stock is back within about a second of the failure |

## Shared shapes

```ts
type Image = { url: string; altText: string; width: number; height: number; position: number };

type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

type Transaction = {
  id: string;
  reference: string;            // our transaction number, also sent to the gateway
  status: TransactionStatus;
  statusMessage: string | null; // reason given by the gateway, if any
  productId: string;
  customerId: string;
  quantity: number;
  unitPriceInCents: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: 'COP';
  deliveryId: string | null;    // set when APPROVED
  createdAt: string;
  finalizedAt: string | null;   // set when the status becomes final
};
```

`APPROVED`, `DECLINED`, `VOIDED` and `ERROR` are final: a final transaction never changes again.

---

## Products

### `GET /products` (UC-01)

`ListProductsQueryDto`:

| Field | Rules |
|---|---|
| `page` | Optional, default 1. `@Type(() => Number) @IsInt() @Min(1)` |
| `search` | Optional. `@IsString() @Length(1, 100)`, trimmed with `@Transform` |

The page size is fixed at 15. Only active products are listed, ordered by name. `search` is a case-insensitive "name contains".

`200`:

```json
{
  "items": [
    {
      "id": "6f1c1f9e-6f5e-4a51-9a59-3d2b6a3c1e11",
      "name": "Wireless Headphones",
      "priceInCents": 25000000,
      "stock": 12,
      "mainImage": { "url": "https://images.example.net/products/6f1c1f9e/0.webp", "altText": "Black wireless headphones", "width": 800, "height": 800, "position": 0 }
    }
  ],
  "page": 1,
  "pageSize": 15,
  "totalItems": 1,
  "totalPages": 1
}
```

No results, or a page past the end, is `200` with `items: []`. `mainImage` is `null` when the product has no images.

Errors: `400 VALIDATION_ERROR`.

### `GET /products/:id` (UC-02)

`200`:

```json
{
  "id": "6f1c1f9e-6f5e-4a51-9a59-3d2b6a3c1e11",
  "name": "Wireless Headphones",
  "description": "Over-ear headphones with noise cancelling.",
  "priceInCents": 25000000,
  "stock": 12,
  "currency": "COP",
  "images": [
    { "url": "https://images.example.net/products/6f1c1f9e/0.webp", "altText": "Front view", "width": 800, "height": 800, "position": 0 },
    { "url": "https://images.example.net/products/6f1c1f9e/1.webp", "altText": "Side view", "width": 800, "height": 800, "position": 1 }
  ]
}
```

- `images` is ordered by `position`; position 0 is the main image.
- `stock` is the number of units that can be bought now: units reserved by `PENDING` transactions are already subtracted.

Errors: `400 VALIDATION_ERROR`, `404 PRODUCT_NOT_FOUND`.

### `GET /products/:id/quote?quantity=2` (UC-03)

Calculates the amounts and checks availability. It does **not** reserve stock: `POST /transactions` checks availability again, atomically.

`QuoteQueryDto`:

| Field | Rules |
|---|---|
| `quantity` | Required. `@Type(() => Number) @IsInt() @Min(1) @Max(10)` |

`200`:

```json
{
  "productId": "6f1c1f9e-6f5e-4a51-9a59-3d2b6a3c1e11",
  "quantity": 2,
  "availableStock": 12,
  "unitPriceInCents": 25000000,
  "productAmountInCents": 50000000,
  "baseFeeInCents": 300000,
  "deliveryFeeInCents": 1000000,
  "totalInCents": 51300000,
  "currency": "COP"
}
```

Errors: `400 VALIDATION_ERROR`, `404 PRODUCT_NOT_FOUND`, `409 INSUFFICIENT_STOCK`.

## Checkout

### `GET /checkout/config` (UC-04)

Everything the frontend needs to tokenize the card and show the terms. Nothing here is secret.

`200`:

```json
{
  "publicKey": "pub_test_xxxxxxxx",
  "tokenizationKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBg...\n-----END PUBLIC KEY-----",
  "currency": "COP",
  "baseFeeInCents": 300000,
  "deliveryFeeInCents": 1000000,
  "acceptance": {
    "endUserPolicy": { "acceptanceToken": "eyJhbGciOi...", "permalink": "https://example.net/terms.pdf" },
    "personalDataAuth": { "acceptanceToken": "eyJhbGciOi...", "permalink": "https://example.net/personal-data.pdf" }
  }
}
```

- `tokenizationKey`: the gateway's RSA public key (PEM) that the browser uses to encrypt the card payload (JWE) before asking the gateway for a card token. The backend gets it from the gateway's `GET /tokens/keys/tokenization` with the public key and may cache it. The browser cannot read that gateway endpoint itself, because the gateway does not answer it with CORS headers. It is a public key: nothing here is secret.

Errors: `502 PAYMENT_GATEWAY_UNAVAILABLE`.

## Customers

### `POST /customers` (UC-05)

Creates the customer, or updates the name and phone when the email already exists.

`CreateCustomerRequestDto`:

| Field | Rules |
|---|---|
| `fullName` | `@IsString() @Length(3, 120)`, trimmed |
| `email` | `@IsEmail() @MaxLength(254)`, trimmed and lowercased with `@Transform` |
| `phone` | `@Matches(/^\+?\d{7,19}$/)` |

```json
{ "fullName": "Jane Doe", "email": "jane@example.com", "phone": "+573001234567" }
```

Returns `201` when the customer is created and `200` when an existing customer is updated. The body is the same in both cases, with masked contact data:

```json
{ "id": "0b8e7d0c-1b0e-4a8e-9a43-55f8c3f7a001", "fullName": "Jane Doe", "email": "j***@example.com", "phone": "*******4567" }
```

Errors: `400 VALIDATION_ERROR`.

### `GET /customers/:id` (UC-06)

`200` with `CustomerResponseDto`. Errors: `400 VALIDATION_ERROR`, `404 CUSTOMER_NOT_FOUND`.

There is no endpoint that looks a customer up by email.

## Transactions

### `POST /transactions` (UC-07)

Creates the transaction in `PENDING`, reserves the stock and sends the payment to the gateway, in one request.

Header `Idempotency-Key` (required, UUID v4). The frontend generates it when the summary opens and keeps it until the transaction is final.

`CreateTransactionRequestDto`:

| Field | Rules |
|---|---|
| `productId` | `@IsUUID('4')` |
| `quantity` | `@IsInt() @Min(1) @Max(10)` |
| `customerId` | `@IsUUID('4')` |
| `shippingAddress` | `@ValidateNested() @Type(() => ShippingAddressDto)` |
| `payment` | `@ValidateNested() @Type(() => PaymentDto)` |

`ShippingAddressDto`:

| Field | Rules |
|---|---|
| `recipientName` | `@IsString() @Length(3, 120)` |
| `recipientPhone` | `@Matches(/^\+?\d{7,19}$/)` |
| `addressLine1` | `@IsString() @Length(5, 200)` |
| `addressLine2` | Optional. `@IsString() @MaxLength(200)` |
| `city` | `@IsString() @Length(2, 100)` |
| `region` | `@IsString() @Length(2, 100)` |
| `postalCode` | Optional. `@Matches(/^\d{6}$/)` |
| `country` | `@IsIn(['CO'])` |

`PaymentDto`:

| Field | Rules |
|---|---|
| `cardToken` | `@IsString() @Length(1, 128)`. Never logged |
| `installments` | `@IsInt() @Min(1) @Max(36)` |
| `acceptanceToken` | `@IsString() @IsNotEmpty()` |
| `personalDataAuthToken` | `@IsString() @IsNotEmpty()` |

```json
{
  "productId": "6f1c1f9e-6f5e-4a51-9a59-3d2b6a3c1e11",
  "quantity": 2,
  "customerId": "0b8e7d0c-1b0e-4a8e-9a43-55f8c3f7a001",
  "shippingAddress": {
    "recipientName": "Jane Doe",
    "recipientPhone": "+573001234567",
    "addressLine1": "Calle 123 # 45-67",
    "addressLine2": "Apto 301",
    "city": "Medellín",
    "region": "Antioquia",
    "postalCode": "050021",
    "country": "CO"
  },
  "payment": {
    "cardToken": "tok_test_xxxxxxxx",
    "installments": 1,
    "acceptanceToken": "eyJhbGciOi...",
    "personalDataAuthToken": "eyJhbGciOi..."
  }
}
```

Responses:
- `201` with `Transaction`: the transaction was created. Its `status` is:
  - `PENDING` when the gateway accepted the payment, or did not answer in time. The status is resolved later.
  - `ERROR` when the gateway rejected the request (for example an invalid token). The stock release job returns the reserved stock within about a second.
- `200` with `Transaction`: an earlier request had the same `Idempotency-Key` and the same body. The existing transaction is returned and the gateway is **not** called again.

Errors:
- `400 VALIDATION_ERROR`.
- `400 IDEMPOTENCY_KEY_REQUIRED`.
- `404 PRODUCT_NOT_FOUND`.
- `404 CUSTOMER_NOT_FOUND`.
- `409 INSUFFICIENT_STOCK`: no transaction is created and the gateway is not called.
- `409 IDEMPOTENCY_KEY_REUSED`: the key belongs to an existing transaction created with a different body, for example after a refresh in which the customer typed the card again and got a new token. `details.transactionId` is that transaction's ID, so the frontend follows it with `GET /transactions/:id` instead of paying again. The gateway is not called.

### `GET /transactions/:id` (UC-08)

Returns the transaction:
- If it is `PENDING` and was sent to the gateway, the backend first asks the gateway for its status with the private key, and finalizes the transaction when that status is final.
- If the gateway does not answer, the stored transaction is returned as is.
- A final transaction is returned from the database without calling the gateway.

`200` with `TransactionResponseDto`. Errors: `400 VALIDATION_ERROR`, `404 TRANSACTION_NOT_FOUND`.

The frontend polls this endpoint every 3 s, up to 20 attempts, until the status is final.

## Deliveries

A delivery is created only when a transaction becomes `APPROVED`.

```ts
type Delivery = {
  id: string;
  transactionId: string;
  status: 'PENDING' | 'IN_TRANSIT' | 'DELIVERED';
  recipientName: string;
  recipientPhone: string;       // masked: "*******4567"
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  region: string;
  postalCode: string | null;
  country: string;
  createdAt: string;
  shippedAt: string | null;
  deliveredAt: string | null;
};
```

### `GET /deliveries/:id` (UC-10)

`200` with `DeliveryResponseDto`. Errors: `400 VALIDATION_ERROR`, `404 DELIVERY_NOT_FOUND`.

### `GET /transactions/:id/delivery` (UC-10)

`200` with `DeliveryResponseDto`. Errors: `400 VALIDATION_ERROR`, `404 TRANSACTION_NOT_FOUND`, `404 DELIVERY_NOT_FOUND`.

## Health

### `GET /health`

`200 { "status": "ok" }`. Used by the load balancer.

## Not part of the HTTP API

- **Payment events (UC-11):** the gateway's webhook goes to an AWS API Gateway endpoint that writes the raw request to an SQS queue. The backend consumes the queue. The frontend never sees it.
- **Stock release job (UC-12):** runs inside the backend every `STOCK_RELEASE_INTERVAL_MS` (default 1000 ms). It:
  1. Marks as `ERROR` ("expired") every `PENDING` transaction that was never sent to the gateway and whose `expires_at` has passed.
  2. Returns the stock of every failed transaction (`DECLINED`, `VOIDED`, `ERROR`) whose `stock_released_at` is still null, exactly once.

  Because of this job, `stock` in the product endpoints can briefly lag behind a failure by about a second.
