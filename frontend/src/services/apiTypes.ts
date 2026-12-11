// Mirrors docs/plans/api-contract.md. Every response is checked by a guard in apiGuards.ts.

export type Image = {
  url: string;
  altText: string;
  width: number;
  height: number;
  position: number;
};

export type ProductSummary = {
  id: string;
  name: string;
  priceInCents: number;
  stock: number;
  mainImage: Image | null;
};

export type ProductPage = {
  items: ProductSummary[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
};

export type Product = {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  stock: number;
  currency: 'COP';
  images: Image[];
};

export type Quote = {
  productId: string;
  quantity: number;
  availableStock: number;
  unitPriceInCents: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: 'COP';
};

export type AcceptanceDocument = {
  acceptanceToken: string;
  permalink: string;
};

export type CheckoutConfig = {
  publicKey: string;
  tokenizationKey: string;
  currency: 'COP';
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  acceptance: {
    endUserPolicy: AcceptanceDocument;
    personalDataAuth: AcceptanceDocument;
  };
};

export type CustomerInput = {
  fullName: string;
  email: string;
  phone: string;
};

export type Customer = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
};

export type ShippingAddress = {
  recipientName: string;
  recipientPhone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  region: string;
  postalCode?: string;
  country: 'CO';
};

export type PaymentInput = {
  cardToken: string;
  installments: number;
  acceptanceToken: string;
  personalDataAuthToken: string;
};

export type CreateTransactionInput = {
  productId: string;
  quantity: number;
  customerId: string;
  shippingAddress: ShippingAddress;
  payment: PaymentInput;
};

export const TRANSACTION_STATUSES = ['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] as const;

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export type Transaction = {
  id: string;
  reference: string;
  status: TransactionStatus;
  statusMessage: string | null;
  productId: string;
  customerId: string;
  quantity: number;
  unitPriceInCents: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: 'COP';
  deliveryId: string | null;
  createdAt: string;
  finalizedAt: string | null;
};

export const DELIVERY_STATUSES = ['PENDING', 'IN_TRANSIT', 'DELIVERED'] as const;

export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export type Delivery = {
  id: string;
  transactionId: string;
  status: DeliveryStatus;
  recipientName: string;
  recipientPhone: string;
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

export type ApiErrorBody = {
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
};

export type ApiError = {
  code: string;
  message: string;
  status: number;
  details?: Record<string, unknown>;
};

export type ApiResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: ApiError };
