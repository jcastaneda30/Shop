# Card data security (frontend)

Card data is typed in the browser and sent **directly from the browser to the payment gateway** to get a single-use token. The backend only receives that token, never the card number, CVC, expiration date or card holder. Nothing related to the card is stored anywhere in the app.

> Status: **implemented** (FE-04). The checklist below matches the code and is covered by tests.

## Flow

1. When the checkout modal opens, `GET /checkout/config` (our backend) returns the **public key**, the **tokenization key** (the gateway's RSA public key, PEM; the browser cannot read it from the gateway itself because of CORS), the fees and the acceptance tokens. They live in `checkout.config`, which is not persisted.
2. On submit, the customer is registered (`POST /customers`, no card field). Then `tokenizeCard` runs in the browser:
   1. The tokenization key (PEM) comes from `checkout.config.tokenizationKey`; the browser does not call the gateway to get it.
   2. The card data (`number`, `cvc`, `exp_month`, `exp_year`, `card_holder`) is encrypted as a compact JWE (`RSA-OAEP-256` + `A256GCM`, with `jose`).
   3. `POST {VITE_PAYMENT_GATEWAY_URL}/tokens/cards` with `{ "payload": "<JWE>" }` returns `data.id` (the single-use token), `data.brand` and `data.last_four`.
3. The token goes into the in-memory vault (a closure created in `main.tsx`, injected as a thunk extra argument). Redux gets only the brand and the last four digits, and the step becomes `summary`.
4. Later, only the token and the acceptance tokens go to our backend (`POST /transactions`, FE-06), and the vault is cleared right after.

The public key is meant to be exposed: it can only tokenize and read acceptance tokens. The private key and the integrity and events secrets live only in the backend.

## Checklist

### State and storage
- [x] Card fields live only in the local state of the form component, **never in Redux**. They are the argument of the `tokenizeCard` thunk, which keeps them nowhere; RTK's `meta.arg` is redacted for the dev tools (`redactCardArgument`).
- [x] The persistence whitelist excludes every card field and the card token (test: persisted state after tokenization).
- [x] The card form state is cleared as soon as tokenization ends, on success and on failure (`finally` in `useCheckoutForm`).
- [x] After a page refresh the customer types the card again: a persisted `summary` (or `paying` without a transaction) goes back to `form` with "For your security, please enter your card again." (`recoverFromRefresh`).
- [ ] Persist the backend transaction id once it is `PENDING` (FE-06).

### Logging and third parties
- [x] Nothing logs card fields, the token, or the tokenization request or response. Errors from the gateway client and the thunk are fixed generic messages and never echo the request.
- [x] No error tracking or analytics are installed.
- [x] No third-party scripts on the checkout screens.

### Browser hardening
- [ ] Content-Security-Policy that only allows our own origin, our API and the payment gateway API (`connect-src`) (deployment, phase 5).
- [x] No `dangerouslySetInnerHTML` with user data.
- [x] Correct `autocomplete` attributes on the card fields.
- [ ] App served only over HTTPS (deployment, phase 5).

### Tests
- [x] The persisted state never contains card fields or the token.
- [x] The card form is cleared after tokenization, on success and on failure.
- [x] The request to our backend (`POST /customers`) contains no card field.
- [x] A double submit during a pending tokenization sends one gateway call.

## Backend counterpart

- The backend does not log the body of `POST /transactions` (it contains the token).
- No card or bank data is stored in the database (see [backend data model](../../backend/docs/database/README.md)).
