import { ImageOff } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { formatMoney } from '@/lib/formatMoney';
import type { ProductSummary } from '@/services/apiTypes';

type ProductCardProps = {
  product: ProductSummary;
};

export function ProductCard({ product }: ProductCardProps) {
  const { mainImage } = product;
  return (
    <Link
      to={`/products/${product.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="relative aspect-square w-full bg-muted">
        {mainImage ? (
          <img
            src={mainImage.url}
            alt={mainImage.altText}
            width={mainImage.width}
            height={mainImage.height}
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <div role="img" aria-label="No image available" className="flex size-full items-center justify-center">
            <ImageOff aria-hidden="true" className="size-8 text-muted-foreground" />
          </div>
        )}
        {product.stock === 0 && (
          <Badge variant="destructive" className="absolute top-2 left-2 bg-background">
            Out of stock
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h2 className="line-clamp-2 text-sm font-medium">{product.name}</h2>
        <p className="mt-auto font-semibold">{formatMoney(product.priceInCents)}</p>
        {product.stock > 0 && <p className="text-xs text-muted-foreground">{product.stock} in stock</p>}
      </div>
    </Link>
  );
}
