import { err, ok, type Result } from '../../../shared/domain/result';
import type { InvalidProduct } from '../errors/product-errors';
import type { ProductImage } from '../value-objects/product-image';

export type ProductProps = {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  stock: number;
  isActive: boolean;
  images: ProductImage[];
};

export class Product {
  private constructor(private readonly props: ProductProps) {}

  static create(props: ProductProps): Result<Product, InvalidProduct> {
    const invalid = (reason: string) =>
      err<InvalidProduct>({ code: 'INVALID_PRODUCT', reason });
    if (props.name.trim() === '') return invalid('The name is empty.');
    if (!Number.isInteger(props.priceInCents) || props.priceInCents <= 0) {
      return invalid('The price must be a positive integer in cents.');
    }
    if (!Number.isInteger(props.stock) || props.stock < 0) {
      return invalid('The stock must be an integer >= 0.');
    }
    const images = [...props.images].sort((a, b) => a.position - b.position);
    return ok(new Product({ ...props, images }));
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get description(): string {
    return this.props.description;
  }
  get priceInCents(): number {
    return this.props.priceInCents;
  }
  get stock(): number {
    return this.props.stock;
  }
  get isActive(): boolean {
    return this.props.isActive;
  }
  get images(): readonly ProductImage[] {
    return this.props.images;
  }

  mainImage(): ProductImage | null {
    return this.props.images.find((image) => image.position === 0) ?? null;
  }
}
