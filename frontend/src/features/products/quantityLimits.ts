// The same maximum as the contract (`quantity` @Max(10)). This only helps the customer:
// the backend checks the stock again.
export const MAX_QUANTITY = 10;

export function maxQuantityFor(stock: number): number {
  return Math.max(0, Math.min(stock, MAX_QUANTITY));
}
