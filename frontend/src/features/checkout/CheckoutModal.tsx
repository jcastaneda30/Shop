import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { selectSelectedProduct } from '@/features/products/productsSelectors';
import { CheckoutForm } from './CheckoutForm';
import { goToStep } from './checkoutSlice';
import { fetchCheckoutConfig } from './checkoutThunks';

export function CheckoutModal() {
  const dispatch = useAppDispatch();
  const isOpen = useAppSelector((state) => state.checkout.step === 'form');
  const quantity = useAppSelector((state) => state.checkout.quantity);
  const product = useAppSelector(selectSelectedProduct).product;

  // The public key and the fees come from our backend each time the modal opens (once per page load).
  useEffect(() => {
    if (isOpen) void dispatch(fetchCheckoutConfig());
  }, [isOpen, dispatch]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && dispatch(goToStep('idle'))}>
      <DialogContent
        className="top-0 left-0 flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:top-1/2 sm:left-1/2 sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl"
      >
        <DialogHeader className="border-b p-4 pr-12">
          <DialogTitle className="text-lg">Checkout</DialogTitle>
          <DialogDescription>
            {product?.name} · {quantity} {quantity === 1 ? 'unit' : 'units'}
          </DialogDescription>
        </DialogHeader>
        <CheckoutForm />
      </DialogContent>
    </Dialog>
  );
}
