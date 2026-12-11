import { FormField } from '@/components/FormField';
import type { CustomerDraft, FieldErrors } from '@/lib/formValidation';
import { CUSTOMER_FIELD_IDS } from './fieldIds';
import { FormSection } from './FormSection';

type CustomerFieldsProps = {
  values: CustomerDraft;
  errors: FieldErrors<CustomerDraft>;
  onChange: (field: keyof CustomerDraft, value: string) => void;
  onBlur: (field: keyof CustomerDraft) => void;
};

export function CustomerFields({ values, errors, onChange, onBlur }: CustomerFieldsProps) {
  const field = (name: keyof CustomerDraft) => ({
    id: CUSTOMER_FIELD_IDS[name],
    value: values[name],
    error: errors[name],
    onChange: (value: string) => onChange(name, value),
    onBlur: () => onBlur(name),
  });

  return (
    <FormSection title="Customer">
      <FormField label="Full name" autoComplete="name" maxLength={120} {...field('fullName')} />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Email" type="email" autoComplete="email" maxLength={254} {...field('email')} />
        <FormField label="Phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={20} {...field('phone')} />
      </div>
    </FormSection>
  );
}
