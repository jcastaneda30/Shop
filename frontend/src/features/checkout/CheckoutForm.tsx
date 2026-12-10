import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { CardFields } from './CardFields';
import { CustomerFields } from './CustomerFields';
import { ShippingFields } from './ShippingFields';
import { useCheckoutForm } from './useCheckoutForm';

// The body scrolls; the footer with the submit button stays visible at every size.
export function CheckoutForm() {
  const form = useCheckoutForm();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void form.submit();
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-4">
        <CustomerFields values={form.customer} errors={form.customerErrors} onChange={form.changeCustomer} onBlur={form.blurCustomer} />
        <ShippingFields
          values={form.shipping}
          errors={form.shippingErrors}
          onChange={form.changeShipping}
          onBlur={form.blurShipping}
          onCopyFromCustomer={form.copyFromCustomer}
        />
        <CardFields values={form.card} errors={form.cardErrors} onChange={form.changeCard} onBlur={form.blurCard} />
      </div>
      <div className="flex flex-col gap-2 border-t bg-popover p-4">
        {form.cardReentryRequired && (
          <p role="status" className="text-sm text-muted-foreground">
            For your security, please enter your card again.
          </p>
        )}
        {form.submitError && (
          <p role="alert" className="text-sm text-destructive">
            {form.submitError}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={form.isSubmitting}>
          Continue
        </Button>
      </div>
    </form>
  );
}
