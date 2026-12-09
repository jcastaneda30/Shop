# Requirements Shop Application

## Backend

### Functional

- The API needs to have stock, transactions, customers and deliveries, with good management of the HTTP methods and codes.
- When the user clicks the payment button:
  1. Create a transaction in PENDING in your backend API and obtain a transaction number.
  2. Call the payment gateway API to complete the payment.
  3. Once payment is completed or failed:
     1. Update the transaction with the transaction result in your Backend.
     2. Assign the product that will be delivered to the customer.
     3. Update the stock of your product.

### Non functional

- Validations in the APIs: validate that the credit card is a valid credit card and its expiration date; also validate the availability of a product before buying.
- Safely handling sensitive data.
- Backend in TypeScript using Nest.JS.
- Business logic must NOT be handled within the routing / controller layer; it could be on a separate layer. Try Hexagonal Architecture and Ports & Adapters pattern.
- Try to use Railway Oriented Programming (ROP) for your Use Cases.
- PostgreSQL for database; database design in the README.md.
- You can use any type of ORM and serialization library.
- The database must be seeded with dummy Products. There's NO need for an endpoint to create new products.
- Tests: more than 80% coverage (add the results in README.md and create them with Jest).

### Documentation

- Folder Architecture
- DB Schema
- Postman Collection or Public Swagger URL

## Frontend

### Functional

- You must create a UI or page to show the product and units available in the stock from your store.
- You must create a UI or page to show the product and units available in the stock from your store (with description and price), that will be bought by the customer.
- Show the customer the payment type button "Pay with credit card", which opens a Modal requesting Credit Card info.
- Customer will complete Credit Card data, which must be validated (MasterCard and VISA number card detection logos is a plus), and Delivery information. (Remember, credit card data must be fake but must follow the structure of credit cards.)
- Next, show the payment summary that includes Product amount, Base fee (always added) and Delivery Fee, with a payment button in a backdrop component.

### Non functional

- Needs to be resilient to a page refresh, saving the client's step.
- ReactJS
- Mobile app
- Responsive for different sizes. Minimum screen size reference: iPhone SE (2020) 1334 x 750 pixels.
- Redux is mandatory.
- Follow Flux Architecture guidelines as much as possible. Additionally, store the payment transaction data securely in the application state or localStorage.
- UX Design is up to you. I'm going to use the shadcn/ui standard library.
- Use CSS frameworks of your preference, but flexbox or grid is encouraged ([guide](https://css-tricks.com/snippets/css/a-guide-to-flexbox/)).
- Tests: more than 80% coverage (add the results in README.md and create them with Jest).

### Documentation

### Flow

0. List of products
1. Product page →
2. Credit Card / Delivery info →
3. Summary →
4. Final status →
5. Product page
