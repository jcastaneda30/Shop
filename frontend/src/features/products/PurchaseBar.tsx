import { CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuantitySelector } from './QuantitySelector';

type PurchaseBarProps = {
  quantity: number;
  stock: number;
  onQuantityChange: (quantity: number) => void;
  onPay: () => void;
};

// Sticky at the bottom of small screens, so the pay button is always reachable;
// part of the info column from md.
export function PurchaseBar({ quantity, stock, onQuantityChange, onPay }: PurchaseBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 p-3 backdrop-blur md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
      <div className="mx-auto flex max-w-6xl items-center gap-3">
        <QuantitySelector quantity={quantity} stock={stock} onChange={onQuantityChange} />
        <Button size="lg" className="h-10 flex-1" onClick={onPay} disabled={stock === 0}>
          <CreditCard data-icon="inline-start" aria-hidden="true" />
          Pay with credit card
        </Button>
      </div>
    </div>
  );
}
