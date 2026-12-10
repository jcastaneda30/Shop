import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Backdrop } from '@/components/Backdrop';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { selectSelectedProduct } from '@/features/products/productsSelectors';
import { fetchProduct } from '@/features/products/productsThunks';
import { AmountRow } from './AmountRow';
import { idempotencyKeyCreated, termAccepted, type TermName } from './checkoutSlice';
import { fetchQuote } from './checkoutThunks';
import { leaveSummary } from './summaryActions';

const TERM_LABELS: Record<TermName, string> = {
  endUserPolicy: 'I accept the terms and conditions',
  personalDataAuth: 'I authorize the processing of my personal data',
};

function QuoteError({ code, availableStock, onChangeQuantity, onRetry }: {
  code: string;
  availableStock: unknown;
  onChangeQuantity: () => void;
  onRetry: () => void;
}) {
  if (code === 'INSUFFICIENT_STOCK') {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-destructive/40 p-3">
        <p>{typeof availableStock === 'number' ? `Only ${availableStock} units are left` : 'There is not enough stock'}</p>
        <Button variant="outline" onClick={onChangeQuantity}>Change quantity</Button>
      </div>
    );
  }
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-destructive/40 p-3">
      <p>We could not load the summary.</p>
      <Button variant="outline" onClick={onRetry}>Try again</Button>
    </div>
  );
}

export function SummaryBackdrop() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const checkout = useAppSelector((state) => state.checkout);
  const product = useAppSelector(selectSelectedProduct).product;
  const { step, productId, quantity, quote, acceptedTerms, tokenization, config, idempotencyKey } = checkout;
  const isOpen = step === 'summary';

  const loadQuote = () => {
    if (productId) void dispatch(fetchQuote({ productId, quantity }));
  };

  // The quote re-checks the stock every time the summary opens.
  useEffect(() => {
    if (!isOpen) return;
    if (productId) void dispatch(fetchQuote({ productId, quantity }));
    // The key is created once per purchase and persisted; the payment task sends it.
    if (!idempotencyKey) dispatch(idempotencyKeyCreated(crypto.randomUUID()));
    // Only on open: the quote and key must not be re-requested on every state change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const isProductGone = isOpen && quote.error?.code === 'PRODUCT_NOT_FOUND';
  useEffect(() => {
    if (!isProductGone) return;
    dispatch(leaveSummary('idle'));
    void navigate('/');
  }, [isProductGone, dispatch, navigate]);

  const changeQuantity = () => {
    dispatch(leaveSummary('idle'));
    // The stock changed, so the product page needs fresh data.
    if (productId) void dispatch(fetchProduct(productId));
  };

  const acceptance = config.data?.acceptance;
  const canPay =
    quote.status === 'succeeded' && acceptedTerms.endUserPolicy && acceptedTerms.personalDataAuth;
  const image = product?.images[0];

  const backLayer = (
    <div className="mx-auto flex max-w-lg items-center gap-3">
      {image && <img src={image.url} alt="" aria-hidden="true" width={64} height={64} className="size-16 rounded-lg object-cover" />}
      <div className="min-w-0">
        <p className="truncate font-medium">{product?.name}</p>
        <p className="text-sm text-muted-foreground">{quantity} {quantity === 1 ? 'unit' : 'units'}</p>
      </div>
    </div>
  );

  const footer = (
    <div className="flex flex-col gap-2">
      {/* The payment itself is wired in the payment task. */}
      <Button size="lg" className="w-full" disabled={!canPay}>Pay</Button>
      <Button variant="ghost" onClick={() => dispatch(leaveSummary('form'))}>Edit details</Button>
    </div>
  );

  return (
    <Backdrop open={isOpen} onClose={() => dispatch(leaveSummary('idle'))} title="Payment summary" backLayer={backLayer} footer={footer}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          {product?.name} · {quantity} {quantity === 1 ? 'unit' : 'units'}
        </p>
        {tokenization.card && (
          <p className="text-sm text-muted-foreground">{tokenization.card.brand} •••• {tokenization.card.lastFour}</p>
        )}
        {quote.status === 'failed' && quote.error && quote.error.code !== 'PRODUCT_NOT_FOUND' && (
          <QuoteError
            code={quote.error.code}
            availableStock={quote.error.details?.availableStock}
            onChangeQuantity={changeQuantity}
            onRetry={loadQuote}
          />
        )}
        {quote.status === 'loading' && <Skeleton role="status" aria-label="Loading summary" className="h-28 w-full" />}
        {quote.data && (
          <dl className="flex flex-col gap-2 text-sm">
            <AmountRow label="Product amount" amountInCents={quote.data.productAmountInCents} />
            <AmountRow label="Base fee" amountInCents={quote.data.baseFeeInCents} />
            <AmountRow label="Delivery fee" amountInCents={quote.data.deliveryFeeInCents} />
            <AmountRow label="Total" amountInCents={quote.data.totalInCents} emphasized />
          </dl>
        )}
        <div className="flex flex-col gap-3 text-sm">
          {(Object.keys(TERM_LABELS) as TermName[]).map((term) => (
            <div key={term} className="flex flex-col gap-1">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                  checked={acceptedTerms[term]}
                  onChange={(event) => dispatch(termAccepted({ term, accepted: event.target.checked }))}
                />
                <span>{TERM_LABELS[term]}</span>
              </label>
              {acceptance && (
                <a
                  href={acceptance[term].permalink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-6 text-primary underline underline-offset-4"
                >
                  Read the {term === 'endUserPolicy' ? 'terms and conditions' : 'personal data policy'}
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </Backdrop>
  );
}
