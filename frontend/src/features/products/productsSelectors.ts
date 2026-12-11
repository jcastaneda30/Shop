import type { RootState } from '@/app/rootReducer';

export const selectProductList = (state: RootState) => state.products.list;
export const selectSelectedProduct = (state: RootState) => state.products.selected;
