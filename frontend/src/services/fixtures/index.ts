// Copied from the examples in docs/plans/api-contract.md. Used by tests and by dev/fixtures-server.mjs.
import type {
  ApiErrorBody,
  CheckoutConfig,
  CreateTransactionInput,
  Customer,
  CustomerInput,
  Delivery,
  Product,
  ProductPage,
  Quote,
  Transaction,
} from '../apiTypes';

export const productIdFixture = '6f1c1f9e-6f5e-4a51-9a59-3d2b6a3c1e11';
export const customerIdFixture = '0b8e7d0c-1b0e-4a8e-9a43-55f8c3f7a001';
export const transactionIdFixture = '9d3c2b1a-7e6f-4d5c-8b4a-3f2e1d0c9b8a';
export const deliveryIdFixture = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

export const productPageFixture: ProductPage = {
  items: [
    {
      id: productIdFixture,
      name: 'Wireless Headphones',
      priceInCents: 25000000,
      stock: 12,
      mainImage: {
        url: 'https://images.example.net/products/6f1c1f9e/0.webp',
        altText: 'Black wireless headphones',
        width: 800,
        height: 800,
        position: 0,
      },
    },
  ],
  page: 1,
  pageSize: 15,
  totalItems: 1,
  totalPages: 1,
};

export const productFixture: Product = {
  id: productIdFixture,
  name: 'Wireless Headphones',
  description: 'Over-ear headphones with noise cancelling.',
  priceInCents: 25000000,
  stock: 12,
  currency: 'COP',
  images: [
    {
      url: 'https://images.example.net/products/6f1c1f9e/0.webp',
      altText: 'Front view',
      width: 800,
      height: 800,
      position: 0,
    },
    {
      url: 'https://images.example.net/products/6f1c1f9e/1.webp',
      altText: 'Side view',
      width: 800,
      height: 800,
      position: 1,
    },
  ],
};

export const quoteFixture: Quote = {
  productId: productIdFixture,
  quantity: 2,
  availableStock: 12,
  unitPriceInCents: 25000000,
  productAmountInCents: 50000000,
  baseFeeInCents: 300000,
  deliveryFeeInCents: 1000000,
  totalInCents: 51300000,
  currency: 'COP',
};

export const checkoutConfigFixture: CheckoutConfig = {
  publicKey: 'pub_test_xxxxxxxx',
  tokenizationKey: '-----BEGIN PUBLIC KEY-----\nMIIBIjANBg\n-----END PUBLIC KEY-----',
  currency: 'COP',
  baseFeeInCents: 300000,
  deliveryFeeInCents: 1000000,
  acceptance: {
    endUserPolicy: {
      acceptanceToken: 'eyJhbGciOi.end-user-policy',
      permalink: 'https://example.net/terms.pdf',
    },
    personalDataAuth: {
      acceptanceToken: 'eyJhbGciOi.personal-data-auth',
      permalink: 'https://example.net/personal-data.pdf',
    },
  },
};

export const customerInputFixture: CustomerInput = {
  fullName: 'Jane Doe',
  email: 'jane@example.com',
  phone: '+573001234567',
};

export const customerFixture: Customer = {
  id: customerIdFixture,
  fullName: 'Jane Doe',
  email: 'j***@example.com',
  phone: '*******4567',
};

export const createTransactionInputFixture: CreateTransactionInput = {
  productId: productIdFixture,
  quantity: 2,
  customerId: customerIdFixture,
  shippingAddress: {
    recipientName: 'Jane Doe',
    recipientPhone: '+573001234567',
    addressLine1: 'Calle 123 # 45-67',
    addressLine2: 'Apto 301',
    city: 'Medellín',
    region: 'Antioquia',
    postalCode: '050021',
    country: 'CO',
  },
  payment: {
    cardToken: 'tok_test_xxxxxxxx',
    installments: 1,
    acceptanceToken: 'eyJhbGciOi.end-user-policy',
    personalDataAuthToken: 'eyJhbGciOi.personal-data-auth',
  },
};

export const pendingTransactionFixture: Transaction = {
  id: transactionIdFixture,
  reference: 'SHOP-20261210-0001',
  status: 'PENDING',
  statusMessage: null,
  productId: productIdFixture,
  customerId: customerIdFixture,
  quantity: 2,
  unitPriceInCents: 25000000,
  productAmountInCents: 50000000,
  baseFeeInCents: 300000,
  deliveryFeeInCents: 1000000,
  totalInCents: 51300000,
  currency: 'COP',
  deliveryId: null,
  createdAt: '2026-12-10T15:04:05.000Z',
  finalizedAt: null,
};

export const approvedTransactionFixture: Transaction = {
  ...pendingTransactionFixture,
  status: 'APPROVED',
  deliveryId: deliveryIdFixture,
  finalizedAt: '2026-12-10T15:04:15.000Z',
};

export const declinedTransactionFixture: Transaction = {
  ...pendingTransactionFixture,
  status: 'DECLINED',
  statusMessage: 'Insufficient funds',
  finalizedAt: '2026-12-10T15:04:15.000Z',
};

export const deliveryFixture: Delivery = {
  id: deliveryIdFixture,
  transactionId: transactionIdFixture,
  status: 'PENDING',
  recipientName: 'Jane Doe',
  recipientPhone: '*******4567',
  addressLine1: 'Calle 123 # 45-67',
  addressLine2: 'Apto 301',
  city: 'Medellín',
  region: 'Antioquia',
  postalCode: '050021',
  country: 'CO',
  createdAt: '2026-12-10T15:04:15.000Z',
  shippedAt: null,
  deliveredAt: null,
};

export const insufficientStockErrorFixture: ApiErrorBody = {
  statusCode: 409,
  code: 'INSUFFICIENT_STOCK',
  message: 'Only 2 units are available.',
  details: { availableStock: 2 },
};

export const productNotFoundErrorFixture: ApiErrorBody = {
  statusCode: 404,
  code: 'PRODUCT_NOT_FOUND',
  message: 'Product not found.',
};
