import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { isFinalStatus } from '@/lib/transactionStatus';
import { goToStep } from './checkoutSlice';
import { fetchTransactionResult } from './checkoutThunks';

const STEPS_ON_THE_PRODUCT_PAGE = ['form', 'summary', 'paying', 'result'];

// Runs once when the app starts, with the state already loaded from localStorage, and takes the
// customer back to where the purchase was. A refresh on the summary without a card token was already
// sent back to the form by recoverFromRefresh. A pending transaction is polled by PaymentProgress
// with its stored ID: nothing here ever sends a payment.
export function useCheckoutRecovery() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const checkout = useAppSelector((state) => state.checkout);
  const hasRun = useRef(false);

  useEffect(() => {
    if (hasRun.current) return;
    hasRun.current = true;

    const { productId, step, transaction } = checkout;
    if (!productId) return;

    if (transaction) {
      if (isFinalStatus(transaction.status)) {
        void dispatch(fetchTransactionResult(transaction.id));
      } else if (step !== 'paying') {
        dispatch(goToStep('paying'));
      }
      void navigate(`/products/${productId}`, { replace: true });
      return;
    }

    if (STEPS_ON_THE_PRODUCT_PAGE.includes(step)) {
      void navigate(`/products/${productId}`, { replace: true });
    }
    // Only the state read at start-up matters; later changes belong to the normal flow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
