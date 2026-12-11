import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination } from './Pagination';
import { ProductCard } from './ProductCard';
import { ProductSearch } from './ProductSearch';
import { useProductListQuery } from './useProductListQuery';

const SKELETON_COUNT = 8;
const GRID_CLASSES = 'grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4';

function ProductGridSkeleton() {
  return (
    <div role="status" aria-label="Loading products" className={GRID_CLASSES}>
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <div key={index} className="flex flex-col overflow-hidden rounded-xl ring-1 ring-foreground/10">
          <Skeleton className="aspect-square w-full rounded-none" />
          <div className="flex flex-col gap-2 p-3">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProductListPage() {
  const { list, page, search, goToPage, changeSearch, retry } = useProductListQuery();
  const products = list.page?.items ?? [];

  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-heading text-2xl font-semibold">Products</h1>
      <ProductSearch value={search} onSearch={changeSearch} />

      {list.status === 'failed' && (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border p-4">
          <p>We could not load the products.</p>
          <Button onClick={() => retry()}>Retry</Button>
        </div>
      )}

      {(list.status === 'idle' || list.status === 'loading') && <ProductGridSkeleton />}

      {list.status === 'succeeded' && products.length === 0 && (
        <p className="py-12 text-center text-muted-foreground">No products found</p>
      )}

      {list.status === 'succeeded' && products.length > 0 && (
        <>
          <ul className={GRID_CLASSES}>
            {products.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
          <Pagination page={page} totalPages={list.page?.totalPages ?? 1} onPageChange={goToPage} />
        </>
      )}
    </section>
  );
}
