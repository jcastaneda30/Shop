# Database model

PostgreSQL data model for the Shop checkout: a **single seller** that sells products to guest customers, charges them by credit card through an external payment gateway and delivers the purchase.

- **Source of truth:** [`schema.dbml`](schema.dbml). Paste it into [dbdiagram.io](https://dbdiagram.io) to render and edit the diagram.
- **Naming:** tables in singular `snake_case` (`product`, `product_image`).
- **Money:** integer amounts in cents (`*_in_cents`); currency `COP`.
- **Keys:** `uuid` primary keys; `timestamptz` for dates.

## Entity relationship diagram

```mermaid
erDiagram
    customer ||--o{ transaction : makes
    product ||--o{ product_image : has
    product ||--o{ transaction : "is bought in"
    transaction ||--o| delivery : generates

    customer {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar phone
    }
    product {
        uuid id PK
        varchar name
        text description
        int price_in_cents
        int stock
        bool is_active
    }
    product_image {
        uuid id PK
        uuid product_id FK
        varchar object_key
        varchar alt_text
        smallint position
    }
    transaction {
        uuid id PK
        varchar reference UK
        uuid customer_id FK
        uuid product_id FK
        uuid idempotency_key UK
        int quantity
        int total_in_cents
        varchar shipping_address_line_1
        varchar shipping_city
        transaction_status status
        varchar external_payment_id UK
        timestamptz payment_attempted_at
        timestamptz expires_at
        timestamptz stock_released_at
    }
    delivery {
        uuid id PK
        uuid transaction_id FK, UK
        delivery_status status
        timestamptz shipped_at
    }
```

> The diagram shows the key columns only. See [`schema.dbml`](schema.dbml) for every column, default and note.

## Tables

| Table | Purpose |
|---|---|
| `customer` | Guest customer identified by `email` (unique). No login or password. |
| `product` | Products for sale, seeded with dummy data. `stock` holds the units available to buy. |
| `product_image` | Images of a product (1 product → n images); `position = 0` is the main image. Stores the bucket `object_key`; the API builds the URL from `IMAGES_BASE_URL`. |
| `transaction` | One purchase attempt: product, quantity, amounts, shipping address snapshot, payment status, gateway id and idempotency key. |
| `delivery` | Shipment created only for an approved transaction (1 transaction → 0..1 delivery). Its address is the transaction's shipping snapshot. |

## Enums

| Enum | Values |
|---|---|
| `transaction_status` | `PENDING`, `APPROVED`, `DECLINED`, `VOIDED`, `ERROR` (same values as the payment gateway) |
| `delivery_status` | `PENDING` (preparing shipment), `IN_TRANSIT`, `DELIVERED` |

## Business rules

### Stock reservation

Stock is **reserved when the transaction is created** (`PENDING`). Only the stock release job returns it:

1. **Reserve:** `UPDATE product SET stock = stock - :quantity WHERE id = :id AND stock >= :quantity`, in the same database transaction that inserts the `transaction` row. If no row is affected, there is not enough stock and the transaction is not created.
2. **Approve:** the transaction moves to `APPROVED` and its `delivery` is created. The stock stays discounted.
3. **Fail:** the transaction moves to `DECLINED`, `VOIDED` or `ERROR`. Finalizing records the status and nothing else.
4. **Expire:** a `PENDING` transaction that was never sent to the gateway (`payment_attempted_at` null) and whose `expires_at` has passed is finalized as `ERROR`.
5. **Release:** the stock release job, every second, returns the units of every failed transaction whose `stock_released_at` is null: `UPDATE transaction SET stock_released_at = now() WHERE id = :id AND stock_released_at IS NULL`, and increments the product's stock only when that update affects one row, in the same database transaction. The partial index `transaction_unreleased_failed_idx` keeps this lookup cheap.

Every status change is conditional (`... WHERE id = :id AND status = 'PENDING'`), so a status synced twice (polling and webhook) changes once, and stock is returned exactly once even with several instances running the job.

### Idempotent payments

`POST /transactions` stores the `Idempotency-Key` header in `idempotency_key` (unique) and a SHA-256 of the normalized request body in `request_fingerprint`. A repeated key with the same fingerprint returns the stored transaction; with a different fingerprint it is rejected.

### Amount snapshot

`transaction` stores a copy of the unit price, base fee, delivery fee and total at purchase time, so later price changes do not alter past purchases. Amounts are always calculated by the backend, never taken from the client.

### Address snapshot

The shipping address is copied into the `shipping_*` columns of `transaction` when it is created. The `delivery` reads it from there, so the shipment keeps its destination even if the customer buys again with another address.

### Sensitive data

No card or bank data is stored. Card data is sent from the frontend straight to the payment gateway to get a single-use token, which is only used to create the payment and is never persisted. The app has no user authentication, so it does not save cards for future purchases.
