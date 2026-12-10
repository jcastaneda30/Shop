import { Loader2 } from 'lucide-react';

export function PaymentProgress() {
  return (
    <div role="status" aria-label="Processing your payment…" className="flex items-center gap-3 rounded-lg border p-3 text-sm">
      <Loader2 aria-hidden="true" className="size-5 animate-spin" />
      <p>Processing your payment…</p>
    </div>
  );
}
