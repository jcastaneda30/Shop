# Requirements Shop Application

App for a product paid through an external payment gateway: onboarding flow that collects customer payment and delivery data, processes the payment, shows the result and updates the stock.

## Backend

### Functional

- The API must have stock, transactions, customers and deliveries, performing different types of requests, with correct use of HTTP methods and status codes.
- Decide what data is requested/responded on each endpoint.
- When the user clicks the payment button:
  1. Create a transaction in PENDING in your backend API and obtain a transaction number.
  2. Call the payment gateway API to complete the payment.
  3. Once payment is completed or failed:
     1. Update the transaction with the transaction result in your Backend.
     2. Assign the product that will be delivered to the customer.
     3. Update the stock of your product.
- Check the final transaction status from the backend (polling the gateway with the private key; webhook optional if the events URL can be configured).

### Non functional

- Validations on each endpoint, thinking of real-life situations, e.g.:
  - Product exists and has availability before buying (and again right before payment).
  - Amounts and fees are calculated in the backend, never trusted from the client.
  - Non-existent IDs, duplicated payments, transactions already finalized.
- Safely handling sensitive data:
  - Card data is tokenized in the frontend; the raw card number never reaches the backend.
  - Keys and secrets in environment variables (`.env`), never in the repository.
- Backend in TypeScript using Nest.JS.
- Business logic must NOT be handled within the routing / controller layer; it could be on a separate layer. Use Hexagonal Architecture and Ports & Adapters pattern.
- Use Railway Oriented Programming (ROP) for the Use Cases.
- PostgreSQL for database; data model design in the README.md.
- You can use any type of ORM and serialization library.
- The database must be seeded with dummy Products. There's NO need for an endpoint to create new products.
- Unit tests are mandatory: more than 80% coverage (add the results in README.md and create them with Jest).

### Documentation

- Folder Architecture
- DB Schema / Data model
- Postman Collection or Public Swagger URL

## Frontend

### Functional

- Single Page App (SPA).
- Create a UI or page to show the product and units available in the stock from your store (with description and price), that will be bought by the customer.
- Show the customer the payment type button "Pay with credit card", which opens a Modal requesting Credit Card info.
- Customer will complete Credit Card data, which must be validated (MasterCard and VISA number card detection logos is a plus), and Delivery information. (Remember, credit card data must be fake but must follow the structure of credit cards.)
- Next, show the payment summary that includes Product amount, Base fee (always added) and Delivery Fee, with a payment button in a [backdrop component](https://m2.material.io/components/backdrop).
- Finally, show the result of the transaction and redirect to the product page with the stock updated.

### Non functional

- Must be resilient: recover the client's progress after a page refresh.
- ReactJS.
- Mobile oriented web app: responsive for multiple screen sizes, focused on mobile design. Minimum screen size reference: iPhone SE (2020) 1334 x 750 pixels.
- UI interactions must work properly and fit into UI boundaries.
- Images must render fast.
- Redux is mandatory.
- Follow Flux Architecture guidelines as much as possible. Additionally, store the payment transaction data securely in the application state or localStorage.
- UX Design is up to you. I'm going to use the shadcn/ui standard library.
- Use CSS frameworks of your preference, but flexbox or grid is encouraged ([guide](https://css-tricks.com/snippets/css/a-guide-to-flexbox/)).
- Unit tests are mandatory: more than 80% coverage (add the results in README.md and create them with Jest).

### Documentation

- Folder Architecture
- State management (Redux store structure)
- Test coverage results

### Flow

0. List of products
1. Product page →
2. Credit Card / Delivery info →
3. Summary →
4. Final status →
5. Product page

## Payment gateway (sandbox)

- Always use the Sandbox environment; no real money transactions.
- Use the UAT sandbox API URL and sandbox keys provided for the test, loaded from environment variables.

## Deployment

- Publish the App and the API using a Cloud provider (AWS recommended: Lambda, ECS, EKS, CloudFront, S3, RDS or DynamoDB).
- The deployed App must be connected to the deployed Backend API.
- Infrastructure as code is a plus.

## Repository rules

- Public GitHub repository only.
- Do NOT use the payment gateway company name anywhere in the repository.
- Do not share the solution with other developers or candidates.
- Show continuous progress: commits, feature branches and pull requests.
- Use AI as coding assistant (mention it in the README).

## Deliverables

1. Completed Frontend App and Backend API.
2. Link of the GitHub repository with README.md updated.
3. Link of the deployed App working connected with the Backend API.

## Evaluation rubric (minimum 100 points)

| Item | Points |
|---|---|
| README completed correctly | 5 |
| Images that render fast and avoid UI/UX out-of-boundaries | 5 |
| Full functionality of the credit card checkout onboarding | 20 |
| API working correctly | 20 |
| More than 80% unit test coverage, Backend and Frontend | 30 |
| App and API deployed through a Cloud provider | 20 |

### Bonus

| Item | Points |
|---|---|
| OWASP alignment, HTTPS and security headers ([observatory](https://observatory.mozilla.org/)) | 5 |
| Fully responsive and working across browsers | 5 |
| CSS skills | 10 |
| Clean code | 10 |
| Hexagonal Architecture with Ports & Adapters | 10 |
| Railway Oriented Programming | 10 |
