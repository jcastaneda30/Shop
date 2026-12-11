import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/components/ui/button';
import { fetchProduct } from '@/features/products/productsThunks';
import { formatMoney } from '@/lib/formatMoney';
import { finishCheckout, startCheckout } from './checkoutSlice';

// After an approval the page returns to the product by itself, unless the customer interacts.
export const RESULT_COUNTDOWN_SECONDS = 8;

export function TransactionResult() {
  const dispatch = useAppDispatch();
  const result = useAppSelector((state) => state.checkout.result);
  const productId = useAppSelector((state) => state.checkout.productId);
  const quantity = useAppSelector((state) => state.checkout.quantity);
  const city = useAppSelector((state) => state.checkout.shippingAddress?.city ?? null);

  const [secondsLeft, setSecondsLeft] = useState(RESULT_COUNTDOWN_SECONDS);
  const [cancelled, setCancelled] = useState(false);

  const status = result?.status ?? null;
  const isApproved = status === 'APPROVED';
  const isFailure = status === 'DECLINED' || status === 'VOIDED' || status === 'ERROR';

  const backToProduct = useCallback(() => {
    dispatch(finishCheckout());
    // The stock changed with the purchase, so the product page needs fresh data.
    if (productId) void dispatch(fetchProduct(productId));
  }, [dispatch, productId]);

  // Any interaction cancels the automatic return.
  useEffect(() => {
    if (!isApproved) return undefined;
    const cancel = () => setCancelled(true);
    window.addEventListener('pointerdown', cancel);
    window.addEventListener('keydown', cancel);
    return () => {
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('keydown', cancel);
    };
  }, [isApproved]);

  useEffect(() => {
    if (!isApproved || cancelled || secondsLeft <= 0) return undefined;
    const timer = setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [isApproved, cancelled, secondsLeft]);

  useEffect(() => {
    if (!isApproved || cancelled || secondsLeft > 0) return;
    backToProduct();
  }, [isApproved, cancelled, secondsLeft, backToProduct]);

  if (!result) return null;

  const title =
    result.status === 'APPROVED'
      ? 'Payment approved'
      : result.status === 'DECLINED'
        ? 'Payment declined'
        : 'We could not process your payment';

  const tryAgain = () => {
    if (productId) dispatch(startCheckout({ productId, quantity }));
  };

  return (
    <section className="flex flex-col items-center gap-4 py-8 text-center">
      {result.status === 'APPROVED' ? (
        <CheckCircle2 aria-hidden="true" className="size-14 text-primary" />
      ) : result.status === 'DECLINED' ? (
        <XCircle aria-hidden="true" className="size-14 text-destructive" />
      ) : (
        <AlertTriangle aria-hidden="true" className="size-14 text-destructive" />
      )}

      <h1 className="font-heading text-2xl font-semibold">{title}</h1>

      {result.status === 'APPROVED' && (
        <>
          <p className="text-sm text-muted-foreground">Reference: {result.reference}</p>
          <p className="text-lg font-semibold">Total: {formatMoney(result.totalInCents)}</p>
          {city && <p className="text-sm">Your order will be delivered to {city}</p>}
        </>
      )}

      {result.status === 'DECLINED' && result.statusMessage && (
        <p className="text-sm text-muted-foreground">{result.statusMessage}</p>
      )}

      {isApproved && !cancelled && (
        <p role="status" className="text-sm text-muted-foreground">
          Returning to the product in {secondsLeft} {secondsLeft === 1 ? 'second' : 'seconds'}
        </p>
      )}

      <div className="flex w-full max-w-sm flex-col gap-2">
        <Button size="lg" onClick={backToProduct}>
          Back to product
        </Button>
        {isFailure && (
          <Button variant="outline" onClick={tryAgain}>
            Try again
          </Button>
        )}
      </div>
    </section>
  );
}
