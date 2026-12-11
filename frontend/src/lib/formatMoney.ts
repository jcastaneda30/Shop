const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

// Amounts come from the backend in cents; the frontend only formats them, never computes them.
export function formatMoney(amountInCents: number): string {
  return copFormatter.format(amountInCents / 100);
}
