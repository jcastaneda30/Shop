import mastercardLogo from '@/assets/card-brands/mastercard.svg';
import visaLogo from '@/assets/card-brands/visa.svg';
import type { CardBrand } from '@/lib/cardValidation';

const BRANDS = {
  visa: { logo: visaLogo, name: 'VISA' },
  mastercard: { logo: mastercardLogo, name: 'MasterCard' },
} as const;

type CardBrandLogoProps = {
  brand: CardBrand;
};

export function CardBrandLogo({ brand }: CardBrandLogoProps) {
  if (brand === 'unknown') {
    return null;
  }
  const { logo, name } = BRANDS[brand];
  return (
    <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <img src={logo} alt="" aria-hidden="true" width={36} height={24} className="h-6 w-9" />
      {name}
    </span>
  );
}
