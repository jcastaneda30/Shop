import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { maxQuantityFor } from './quantityLimits';


type QuantitySelectorProps = {
  quantity: number;
  stock: number;
  onChange: (quantity: number) => void;
};

export function QuantitySelector({ quantity, stock, onChange }: QuantitySelectorProps) {
  const max = maxQuantityFor(stock);
  const disabled = max === 0;

  return (
    <div className="flex items-center gap-1 rounded-lg border p-0.5">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Decrease quantity"
        onClick={() => onChange(quantity - 1)}
        disabled={disabled || quantity <= 1}
      >
        <Minus aria-hidden="true" />
      </Button>
      <span role="status" aria-label="Quantity" className="w-6 text-center font-medium tabular-nums">
        {quantity}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Increase quantity"
        onClick={() => onChange(quantity + 1)}
        disabled={disabled || quantity >= max}
      >
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );
}
