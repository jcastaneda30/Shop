import {
  DELIVERY_STATUSES,
  TRANSACTION_STATUSES,
  type AcceptanceDocument,
  type ApiErrorBody,
  type CheckoutConfig,
  type Customer,
  type Delivery,
  type Image,
  type Product,
  type ProductPage,
  type ProductSummary,
  type Quote,
  type Transaction,
  type TransactionStatus,
} from './apiTypes';

export type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

export function isNullableString(value: unknown): value is string | null {
  return value === null || isString(value);
}

function hasStrings(value: UnknownRecord, keys: readonly string[]): boolean {
  return keys.every((key) => isString(value[key]));
}

function hasIntegers(value: UnknownRecord, keys: readonly string[]): boolean {
  return keys.every((key) => isInteger(value[key]));
}

function hasNullableStrings(value: UnknownRecord, keys: readonly string[]): boolean {
  return keys.every((key) => isNullableString(value[key]));
}

function isImage(value: unknown): value is Image {
  return (
    isRecord(value) &&
    hasStrings(value, ['url', 'altText']) &&
    hasIntegers(value, ['width', 'height', 'position'])
  );
}

function isProductSummary(value: unknown): value is ProductSummary {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'name']) &&
    hasIntegers(value, ['priceInCents', 'stock']) &&
    (value.mainImage === null || isImage(value.mainImage))
  );
}

export function isProductPage(value: unknown): value is ProductPage {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isProductSummary) &&
    hasIntegers(value, ['page', 'pageSize', 'totalItems', 'totalPages'])
  );
}

export function isProduct(value: unknown): value is Product {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'name', 'description']) &&
    hasIntegers(value, ['priceInCents', 'stock']) &&
    value.currency === 'COP' &&
    Array.isArray(value.images) &&
    value.images.every(isImage)
  );
}

export function isQuote(value: unknown): value is Quote {
  return (
    isRecord(value) &&
    isString(value.productId) &&
    hasIntegers(value, [
      'quantity',
      'availableStock',
      'unitPriceInCents',
      'productAmountInCents',
      'baseFeeInCents',
      'deliveryFeeInCents',
      'totalInCents',
    ]) &&
    value.currency === 'COP'
  );
}

function isAcceptanceDocument(value: unknown): value is AcceptanceDocument {
  return isRecord(value) && hasStrings(value, ['acceptanceToken', 'permalink']);
}

export function isCheckoutConfig(value: unknown): value is CheckoutConfig {
  return (
    isRecord(value) &&
    isString(value.publicKey) &&
    isString(value.tokenizationKey) &&
    value.currency === 'COP' &&
    hasIntegers(value, ['baseFeeInCents', 'deliveryFeeInCents']) &&
    isRecord(value.acceptance) &&
    isAcceptanceDocument(value.acceptance.endUserPolicy) &&
    isAcceptanceDocument(value.acceptance.personalDataAuth)
  );
}

export function isCustomer(value: unknown): value is Customer {
  return isRecord(value) && hasStrings(value, ['id', 'fullName', 'email', 'phone']);
}

export function isTransactionStatus(value: unknown): value is TransactionStatus {
  return TRANSACTION_STATUSES.some((status) => status === value);
}

export function isTransaction(value: unknown): value is Transaction {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'reference', 'productId', 'customerId', 'createdAt']) &&
    isTransactionStatus(value.status) &&
    hasNullableStrings(value, ['statusMessage', 'deliveryId', 'finalizedAt']) &&
    hasIntegers(value, [
      'quantity',
      'unitPriceInCents',
      'productAmountInCents',
      'baseFeeInCents',
      'deliveryFeeInCents',
      'totalInCents',
    ]) &&
    value.currency === 'COP'
  );
}

export function isDelivery(value: unknown): value is Delivery {
  return (
    isRecord(value) &&
    hasStrings(value, [
      'id',
      'transactionId',
      'recipientName',
      'recipientPhone',
      'addressLine1',
      'city',
      'region',
      'country',
      'createdAt',
    ]) &&
    DELIVERY_STATUSES.some((status) => status === value.status) &&
    hasNullableStrings(value, ['addressLine2', 'postalCode', 'shippedAt', 'deliveredAt'])
  );
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    isRecord(value) &&
    isInteger(value.statusCode) &&
    hasStrings(value, ['code', 'message']) &&
    (value.details === undefined || isRecord(value.details))
  );
}
