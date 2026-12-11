import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/components/ui/button';
import { isFinalStatus } from '@/lib/transactionStatus';
import { startPolling, stopPolling } from './checkoutThunks';

export function PaymentProgress() {
  const dispatch = useAppDispatch();
  const transaction = useAppSelector((state) => state.checkout.transaction);
  const exhausted = useAppSelector((state) => state.checkout.polling.exhausted);
  const transactionId = transaction && !isFinalStatus(transaction.status) ? transaction.id : null;

  // Starts polling with the stored ID (also after a refresh, with no second payment) and stops it on unmount.
  useEffect(() => {
    if (!transactionId || exhausted) return;
    dispatch(startPolling(transactionId));
    return stopPolling;
  }, [dispatch, transactionId, exhausted]);

  if (exhausted && transactionId) {
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-lg border p-3 text-sm">
        <p>Your payment is still being processed</p>
        <Button type="button" variant="outline" size="sm" onClick={() => dispatch(startPolling(transactionId))}>
          Check again
        </Button>
      </div>
    );
  }

  return (
    <div role="status" aria-label="Processing your payment…" className="flex items-center gap-3 rounded-lg border p-3 text-sm">
      <Loader2 aria-hidden="true" className="size-5 animate-spin" />
      <p>Processing your payment…</p>
    </div>
  );
}
