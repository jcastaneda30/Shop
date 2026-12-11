import {
  andThen,
  andThenAsync,
  err,
  map,
  ok,
  type Result,
} from '../../../shared/domain/result';
import {
  Money,
  type InvalidMoney,
} from '../../../shared/domain/value-objects/money';
import {
  Quantity,
  type InvalidQuantity,
} from '../../../shared/domain/value-objects/quantity';
import type { Product } from '../../domain/entities/product';
import type {
  InsufficientStock,
  ProductNotFound,
} from '../../domain/errors/product-errors';
import type { FeePolicy } from '../../domain/ports/fee-policy';
import type { ProductRepository } from '../../domain/ports/product-repository';
import {
  calculatePurchase,
  type PurchaseAmounts,
} from '../../domain/services/pricing';

export type QuotePurchaseInput = { productId: string; quantity: number };

export type QuotePurchaseOutput = PurchaseAmounts & {
  productId: string;
  quantity: number;
  availableStock: number;
  currency: 'COP';
};

export type QuotePurchaseError =
  InvalidQuantity | ProductNotFound | InsufficientStock | InvalidMoney;

/**
 * UC-03 Quote: calculates the amounts of a purchase and checks that the units
 * are available. It does not reserve stock; UC-07 checks again, atomically.
 */
export class QuotePurchaseUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly fees: FeePolicy,
  ) {}

  async execute(
    input: QuotePurchaseInput,
  ): Promise<Result<QuotePurchaseOutput, QuotePurchaseError>> {
    return andThenAsync(Quantity.create(input.quantity), async (quantity) =>
      andThen(await this.findProduct(input.productId), (product) =>
        andThen(this.checkStock(product, quantity), () =>
          map(Money.fromCents(product.priceInCents), (unitPrice) => ({
            productId: product.id,
            quantity: quantity.units,
            availableStock: product.stock,
            ...calculatePurchase(unitPrice, quantity, this.fees),
            currency: unitPrice.currency,
          })),
        ),
      ),
    );
  }

  private async findProduct(
    productId: string,
  ): Promise<Result<Product, ProductNotFound>> {
    const product = await this.products.findById(productId);
    return product
      ? ok(product)
      : err({ code: 'PRODUCT_NOT_FOUND', productId });
  }

  private checkStock(
    product: Product,
    quantity: Quantity,
  ): Result<Product, InsufficientStock> {
    return product.stock >= quantity.units
      ? ok(product)
      : err({ code: 'INSUFFICIENT_STOCK', availableStock: product.stock });
  }
}
