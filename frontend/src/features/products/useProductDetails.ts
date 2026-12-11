import { useCallback, useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { selectSelectedProduct } from './productsSelectors';
import { fetchProduct } from './productsThunks';

export function useProductDetails(productId: string) {
  const dispatch = useAppDispatch();
  const selected = useAppSelector(selectSelectedProduct);
  const load = useCallback(() => dispatch(fetchProduct(productId)), [dispatch, productId]);

  useEffect(() => {
    const request = load();
    return () => request.abort();
  }, [load]);

  // The store may still hold another product while this one loads.
  const product = selected.product?.id === productId ? selected.product : null;
  return { status: selected.status, product, error: selected.error, retry: load };
}
