import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CheckoutModal } from '@/features/checkout/CheckoutModal';
import { SummaryBackdrop } from '@/features/checkout/SummaryBackdrop';
import { TransactionResult } from '@/features/checkout/TransactionResult';
import { startCheckout } from '@/features/checkout/checkoutSlice';
import { formatMoney } from '@/lib/formatMoney';
import { ProductGallery } from './ProductGallery';
import { PurchaseBar } from './PurchaseBar';
import { maxQuantityFor } from './quantityLimits';
import { useProductDetails } from './useProductDetails';

// A malformed id can never be a product, so it reads as "not found" too.
const NOT_FOUND_CODES = ['PRODUCT_NOT_FOUND', 'VALIDATION_ERROR'];

function ProductPageSkeleton() {
  return (
    <div role="status" aria-label="Loading product" className="grid gap-6 md:grid-cols-2">
      <Skeleton className="aspect-square w-full rounded-xl" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-20 w-full" />
      </div>
    </div>
  );
}

export function ProductPage() {
  const { productId = '' } = useParams();
  const dispatch = useAppDispatch();
  const { status, product, error, retry } = useProductDetails(productId);
  const [quantity, setQuantity] = useState(1);
  const step = useAppSelector((state) => state.checkout.step);
  const result = useAppSelector((state) => state.checkout.result);

  // During the result screen the product info gives way to the outcome of the purchase.
  if (step === 'result' && result) {
    return <TransactionResult />;
  }

  if (status === 'failed' && error && NOT_FOUND_CODES.includes(error.code)) {
    return (
      <section className="flex flex-col items-start gap-4">
        <h1 className="font-heading text-2xl font-semibold">Product not found</h1>
        <Link to="/" className="text-primary underline underline-offset-4">
          Back to products
        </Link>
      </section>
    );
  }

  if (status === 'failed') {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border p-4">
        <p>We could not load this product.</p>
        <Button onClick={() => retry()}>Retry</Button>
      </div>
    );
  }

  if (!product) {
    return <ProductPageSkeleton />;
  }

  // The stock can drop below the chosen quantity after a refresh of the product.
  const chosenQuantity = Math.max(1, Math.min(quantity, maxQuantityFor(product.stock)));

  return (
    <article className="grid gap-6 pb-20 md:grid-cols-2 md:gap-10 md:pb-0">
      <ProductGallery images={product.images} productName={product.name} />
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-2xl font-semibold break-words md:text-3xl">{product.name}</h1>
          <p className="text-2xl font-semibold">{formatMoney(product.priceInCents)}</p>
          {product.stock > 0 ? (
            <p className="text-sm text-muted-foreground">{product.stock} units in stock</p>
          ) : (
            <Badge variant="destructive">Out of stock</Badge>
          )}
        </div>
        <p className="leading-relaxed text-muted-foreground">{product.description}</p>
        <PurchaseBar
          quantity={chosenQuantity}
          stock={product.stock}
          onQuantityChange={setQuantity}
          onPay={() => dispatch(startCheckout({ productId: product.id, quantity: chosenQuantity }))}
        />
      </div>
      <CheckoutModal />
      <SummaryBackdrop />
    </article>
  );
}
