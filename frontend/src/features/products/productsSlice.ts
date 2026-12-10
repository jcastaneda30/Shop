import { createSlice } from '@reduxjs/toolkit';
import type { AsyncStatus, SerializableError } from '@/lib/asyncState';
import type { ProductPage } from '@/services/apiTypes';
import { fetchProducts } from './productsThunks';

export type ProductListState = {
  status: AsyncStatus;
  page: ProductPage | null;
  error: SerializableError | null;
  // Only the newest request may write the list, so a slow older search never wins.
  requestId: string | null;
};

export type ProductsState = {
  list: ProductListState;
};

export const initialProductsState: ProductsState = {
  list: { status: 'idle', page: null, error: null, requestId: null },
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
        state.list.error = action.payload ?? { code: 'UNKNOWN_ERROR', message: 'Something went wrong.' };
      });
  },
});

export const productsReducer = productsSlice.reducer;
