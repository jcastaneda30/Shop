import { CardBrandLogo } from '@/components/CardBrandLogo';
import { FormField } from '@/components/FormField';
import {
  detectBrand,
  formatCardNumber,
  formatExpiry,
  onlyDigits,
  type CardErrors,
  type CardFields as CardFieldValues,
} from '@/lib/cardValidation';
import { CARD_FIELD_IDS } from './fieldIds';
import { FormSection } from './FormSection';

type CardFieldsProps = {
  values: CardFieldValues;
  errors: CardErrors;
  onChange: (field: keyof CardFieldValues, value: string) => void;
  onBlur: (field: keyof CardFieldValues) => void;
};

// Presentational only: the card values live in the local state of the checkout form and
// never reach Redux, storage or a request to our API.
export function CardFields({ values, errors, onChange, onBlur }: CardFieldsProps) {
  const field = (name: keyof CardFieldValues, format: (value: string) => string) => ({
    id: CARD_FIELD_IDS[name],
    value: values[name],
    error: errors[name],
    onChange: (value: string) => onChange(name, format(value)),
    onBlur: () => onBlur(name),
  });

  return (
    <FormSection title="Credit card" action={<CardBrandLogo brand={detectBrand(values.number)} />}>
      <FormField
        label="Card number"
        autoComplete="cc-number"
        inputMode="numeric"
        placeholder="1234 1234 1234 1234"
        {...field('number', formatCardNumber)}
      />
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label="Expiration (MM/YY)"
          autoComplete="cc-exp"
          inputMode="numeric"
          placeholder="MM/YY"
          maxLength={5}
          {...field('expiry', (value) => formatExpiry(value, values.expiry))}
        />
        <FormField
          label="CVC"
          autoComplete="cc-csc"
          inputMode="numeric"
          maxLength={3}
          {...field('cvc', (value) => onlyDigits(value).slice(0, 3))}
        />
      </div>
      <FormField label="Name on the card" autoComplete="cc-name" maxLength={60} {...field('holder', (value) => value)} />
    </FormSection>
  );
}
