# Card data security (frontend)

Card data is typed in the browser and sent **directly from the browser to the payment gateway** to get a single-use token. The backend only receives that token, never the card number, CVC, expiration date or card holder. Nothing related to the card is stored anywhere in the app.

> Status: **pending**. These rules apply when the checkout is implemented (roadmap FE-02, FE-03, FE-07 and phase 5).

## Flow

1. Get the acceptance tokens with the **public key** (`GET /merchants/info`, header `x-merchant-public-key`) and show both terms links to the customer.
2. Get the tokenization encryption key (`GET /tokens/keys/tokenization`) and encrypt the card data (RSA-OAEP-256 + AES-GCM-256).
3. Send the encrypted payload to `POST /tokens/cards` with the public key and receive `tok_...` (single use, temporary).
4. Send only the token and the acceptance tokens to our backend (`POST /transactions`). The backend creates the payment with the private key and the integrity signature.

The public key is meant to be exposed: it can only tokenize and read acceptance tokens. The private key and the integrity and events secrets live only in the backend.

## Pending checklist

### State and storage
- [ ] Card fields live only in the local state of the form component, **never in Redux**.
- [ ] `redux-persist` (or any `localStorage` / `sessionStorage` usage) excludes every card field and the card token.
- [ ] Clear the card form state as soon as the token is received.
- [ ] After a page refresh the customer types the card again; only the step, delivery data and the backend transaction id are restored.
- [ ] Persist the backend transaction id once it is `PENDING`, so a refresh resumes polling instead of paying twice.

### Logging and third parties
- [ ] No `console.log` of card fields, the tokenization request or its response.
- [ ] Error tracking / analytics (if added) do not capture the card form or request bodies.
- [ ] No third-party scripts on the checkout screens.

### Browser hardening
- [ ] Content-Security-Policy that only allows our own origin, our API and the payment gateway API (`connect-src`).
- [ ] No `dangerouslySetInnerHTML` with user data.
- [ ] Correct `autocomplete` attributes: `cc-name`, `cc-number`, `cc-exp-month`, `cc-exp-year`, `cc-csc`.
- [ ] App served only over HTTPS.

### Tests
- [ ] Test that the persisted state never contains card fields or the token.
- [ ] Test that the card form is cleared after tokenization.
- [ ] Test that the request to our backend contains the token but no card fields.

## Backend counterpart

- The backend does not log the body of `POST /transactions` (it contains the token).
- No card or bank data is stored in the database (see [backend data model](../../backend/docs/database/README.md)).
