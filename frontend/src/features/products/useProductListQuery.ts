import { useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { selectProductList } from './productsSelectors';
import { fetchProducts } from './productsThunks';

function parsePage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

// The page and the search live in the URL, so a refresh or a shared link keeps them.
export function useProductListQuery() {
  const dispatch = useAppDispatch();
  const list = useAppSelector(selectProductList);
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePage(searchParams.get('page'));
  const search = searchParams.get('search') ?? '';

  const load = useCallback(() => dispatch(fetchProducts({ page, search })), [dispatch, page, search]);

  useEffect(() => {
    const request = load();
    return () => request.abort();
  }, [load]);

  const setQuery = useCallback(
    (next: { page: number; search: string }) => {
      const params = new URLSearchParams();
      if (next.page > 1) params.set('page', String(next.page));
      if (next.search) params.set('search', next.search);
      setSearchParams(params);
    },
    [setSearchParams],
  );

  const goToPage = useCallback((nextPage: number) => setQuery({ page: nextPage, search }), [setQuery, search]);
  const changeSearch = useCallback((nextSearch: string) => setQuery({ page: 1, search: nextSearch }), [setQuery]);

  return { list, page, search, goToPage, changeSearch, retry: load };
}
