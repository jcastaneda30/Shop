import type { Product } from '../../src/products/domain/entities/product';
import type {
  ProductPageQuery,
  ProductRepository,
} from '../../src/products/domain/ports/product-repository';

/** Fake of ProductRepository for use case specs. Behaves like the Prisma adapter. */
export class InMemoryProductRepository implements ProductRepository {
  readonly products = new Map<string, Product>();
  lastPageQuery: ProductPageQuery | undefined;

  constructor(products: Product[] = []) {
    products.forEach((product) => this.products.set(product.id, product));
  }

  findPage(query: ProductPageQuery) {
    this.lastPageQuery = query;
    const term = query.search?.toLowerCase();
    const matching = [...this.products.values()]
      .filter((product) => product.isActive)
      .filter((product) => !term || product.name.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name));
    const start = (query.page - 1) * query.pageSize;
    return Promise.resolve({
      items: matching.slice(start, start + query.pageSize),
      totalItems: matching.length,
    });
  }

  findById(id: string) {
    const product = this.products.get(id);
    return Promise.resolve(product?.isActive ? product : null);
  }
}
