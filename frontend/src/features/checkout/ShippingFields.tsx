import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import type { FieldErrors, ShippingAddressDraft } from '@/lib/formValidation';
import { SHIPPING_FIELD_IDS } from './fieldIds';
import { FormSection } from './FormSection';

type EditableField = Exclude<keyof ShippingAddressDraft, 'country'>;

type ShippingFieldsProps = {
  values: ShippingAddressDraft;
  errors: FieldErrors<ShippingAddressDraft>;
  onChange: (field: EditableField, value: string) => void;
  onBlur: (field: EditableField) => void;
  onCopyFromCustomer: () => void;
};

export function ShippingFields({ values, errors, onChange, onBlur, onCopyFromCustomer }: ShippingFieldsProps) {
  const field = (name: EditableField) => ({
    id: SHIPPING_FIELD_IDS[name],
    value: values[name],
    error: errors[name],
    onChange: (value: string) => onChange(name, value),
    onBlur: () => onBlur(name),
  });

  return (
    <FormSection
      title="Delivery"
      action={
        <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={onCopyFromCustomer}>
          Same as customer
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Recipient name" autoComplete="shipping name" maxLength={120} {...field('recipientName')} />
        <FormField
          label="Recipient phone"
          type="tel"
          autoComplete="shipping tel"
          inputMode="tel"
          maxLength={20}
          {...field('recipientPhone')}
        />
      </div>
      <FormField label="Address" autoComplete="address-line1" maxLength={200} {...field('addressLine1')} />
      <FormField
        label="Apartment, suite"
        optional
        autoComplete="address-line2"
        maxLength={200}
        {...field('addressLine2')}
      />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="City" autoComplete="address-level2" maxLength={100} {...field('city')} />
        <FormField label="Department" autoComplete="address-level1" maxLength={100} {...field('region')} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label="Postal code"
          optional
          autoComplete="postal-code"
          inputMode="numeric"
          maxLength={6}
          {...field('postalCode')}
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-sm font-medium">Country</span>
          <span className="flex h-10 items-center text-muted-foreground">Colombia</span>
        </div>
      </div>
    </FormSection>
  );
}
