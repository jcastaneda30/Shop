import { createSlice } from '@reduxjs/toolkit';
import type { AsyncStatus, SerializableError } from '@/lib/asyncState';
import type { Product, ProductPage } from '@/services/apiTypes';
import { fetchProduct, fetchProducts } from './productsThunks';

export type ProductListState = {
  status: AsyncStatus;
  page: ProductPage | null;
  error: SerializableError | null;
  // Only the newest request may write the list, so a slow older search never wins.
  requestId: string | null;
};

export type SelectedProductState = {
  status: AsyncStatus;
  productId: string | null;
  product: Product | null;
  error: SerializableError | null;
  requestId: string | null;
};

export type ProductsState = {
  list: ProductListState;
  selected: SelectedProductState;
};

const UNKNOWN_ERROR: SerializableError = { code: 'UNKNOWN_ERROR', message: 'Something went wrong.' };

export const initialProductsState: ProductsState = {
  list: { status: 'idle', page: null, error: null, requestId: null },
  selected: { status: 'idle', productId: null, product: null, error: null, requestId: null },
};

const productsSlice = createSlice({
  name: 'products',
  initialState: initialProductsState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state, action) => {
        state.list.status = 'loading';
        state.list.error = null;
        state.list.requestId = action.meta.requestId;
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        if (state.list.requestId !== action.meta.requestId) {
          return;
        }
        state.list.status = 'succeeded';
        state.list.page = action.payload;
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        if (state.list.requestId !== action.meta.requestId) {
          return;
        }
        state.list.status = 'failed';
        state.list.error = action.payload ?? UNKNOWN_ERROR;
      })
      .addCase(fetchProduct.pending, (state, action) => {
        const { selected } = state;
        // Refetching the same product (to refresh its stock) keeps it on screen meanwhile.
        if (selected.productId !== action.meta.arg) {
          selected.product = null;
        }
        selected.status = 'loading';
        selected.productId = action.meta.arg;
        selected.error = null;
        selected.requestId = action.meta.requestId;
      })
      .addCase(fetchProduct.fulfilled, (state, action) => {
        if (state.selected.requestId !== action.meta.requestId) {
          return;
        }
        state.selected.status = 'succeeded';
        state.selected.product = action.payload;
      })
      .addCase(fetchProduct.rejected, (state, action) => {
        if (state.selected.requestId !== action.meta.requestId) {
          return;
        }
        state.selected.status = 'failed';
        state.selected.product = null;
        state.selected.error = action.payload ?? UNKNOWN_ERROR;
      });
  },
});

export const productsReducer = productsSlice.reducer;
