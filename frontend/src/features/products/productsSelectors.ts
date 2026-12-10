import type { RootState } from '@/app/rootReducer';

export const selectProductList = (state: RootState) => state.products.list;
