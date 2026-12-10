import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/formatMoney';

type AmountRowProps = {
  label: string;
  amountInCents: number;
  emphasized?: boolean;
};

// Shows an amount from the backend's quote. It never adds or converts anything.
export function AmountRow({ label, amountInCents, emphasized = false }: AmountRowProps) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4', emphasized && 'border-t pt-3 text-base font-bold')}>
      <dt className={cn(!emphasized && 'text-muted-foreground')}>{label}</dt>
      <dd className="tabular-nums">{formatMoney(amountInCents)}</dd>
    </div>
  );
}
