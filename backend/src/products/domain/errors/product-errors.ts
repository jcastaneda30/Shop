export type InvalidProduct = { code: 'INVALID_PRODUCT'; reason: string };
export type ProductNotFound = { code: 'PRODUCT_NOT_FOUND'; productId: string };
export type InsufficientStock = {
  code: 'INSUFFICIENT_STOCK';
  availableStock: number;
};
