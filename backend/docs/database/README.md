# Database model

PostgreSQL data model for the Shop checkout: a **single seller** that sells products to guest customers, charges them by credit card through an external payment gateway and delivers the purchase.

- **Source of truth:** [`schema.dbml`](schema.dbml). Paste it into [dbdiagram.io](https://dbdiagram.io) to render and edit the diagram.
- **Naming:** tables in singular `snake_case` (`product`, `product_image`).
- **Money:** integer amounts in cents (`*_in_cents`); currency `COP`.
- **Keys:** `uuid` primary keys; `timestamptz` for dates.

## Entity relationship diagram

```mermaid
erDiagram
    customer ||--o{ address : has
    customer ||--o{ transaction : makes
    product ||--o{ product_image : has
    product ||--o{ transaction : "is bought in"
    address ||--o{ transaction : "ships to"
    transaction ||--o| delivery : generates

    customer {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar phone
    }
    address {
        uuid id PK
        uuid customer_id FK
        varchar address_line_1
        varchar city
        varchar region
        char country
        varchar recipient_name
        varchar recipient_phone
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
        varchar url
        varchar alt_text
        smallint position
    }
    transaction {
        uuid id PK
        varchar reference UK
        uuid customer_id FK
        uuid product_id FK
        uuid address_id FK
        int quantity
        int total_in_cents
        transaction_status status
        varchar external_payment_id UK
        timestamptz expires_at
    }
    delivery {
        uuid id PK
        uuid transaction_id FK, UK
        delivery_status status
        varchar address_line_1
        varchar city
    }
```

> The diagram shows the key columns only. See [`schema.dbml`](schema.dbml) for every column, default and note.

## Tables

| Table | Purpose |
|---|---|
| `customer` | Guest customer identified by `email` (unique). No login or password. |
| `address` | Delivery addresses of a customer (1 customer → n addresses). |
| `product` | Products for sale, seeded with dummy data. `stock` holds the units available to buy. |
| `product_image` | Images of a product (1 product → n images); `position = 0` is the main image. |
| `transaction` | One purchase attempt: product, quantity, amounts, payment status and gateway id. |
| `delivery` | Shipment created only for an approved transaction (1 transaction → 0..1 delivery). |

## Enums

| Enum | Values |
|---|---|
| `transaction_status` | `PENDING`, `APPROVED`, `DECLINED`, `VOIDED`, `ERROR` (same values as the payment gateway) |
| `delivery_status` | `PENDING` (preparing shipment), `IN_TRANSIT`, `DELIVERED` |

## Business rules

### Stock reservation

Stock is **reserved when the transaction is created** (`PENDING`) and returned if the payment does not succeed:

1. **Reserve:** `UPDATE product SET stock = stock - :quantity WHERE id = :id AND stock >= :quantity`. If no row is affected, there is not enough stock and the transaction is not created.
2. **Approve:** the transaction moves to `APPROVED` and its `delivery` is created. The stock stays discounted.
3. **Fail:** the transaction moves to `DECLINED`, `VOIDED` or `ERROR` and the reserved units go back to `product.stock`.
4. **Expire:** a `PENDING` transaction without `external_payment_id` after `expires_at` (the customer left before paying) is closed and its units go back to stock.

Every status change is conditional (`... WHERE id = :id AND status = 'PENDING'`). Stock is returned only when that update affects one row, inside the same database transaction, so a status synced twice (polling and webhook) never returns stock twice.

### Amount snapshot

`transaction` stores a copy of the unit price, base fee, delivery fee and total at purchase time, so later price changes do not alter past purchases. Amounts are always calculated by the backend, never taken from the client.

### Address snapshot

`delivery` copies the recipient and address fields when it is created, so the shipment keeps its destination even if the customer's `address` changes later.

### Sensitive data

No card or bank data is stored. Card data is sent from the frontend straight to the payment gateway to get a single-use token, which is only used to create the payment and is never persisted. The app has no user authentication, so it does not save cards for future purchases.
