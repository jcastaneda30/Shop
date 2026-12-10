import { createAppAsyncThunk } from '@/app/hooks';
import type { ListProductsQuery } from '@/services/apiClient';

export const fetchProducts = createAppAsyncThunk(
  'products/fetchProducts',
  async (query: ListProductsQuery, { extra, signal, rejectWithValue }) => {
    const result = await extra.api.listProducts(query, { signal });
    if (!result.ok) {
      return rejectWithValue({ code: result.error.code, message: result.error.message });
    }
    return result.data;
  },
);

export const fetchProduct = createAppAsyncThunk(
  'products/fetchProduct',
  async (productId: string, { extra, signal, rejectWithValue }) => {
    const result = await extra.api.getProduct(productId, { signal });
    if (!result.ok) {
      return rejectWithValue({ code: result.error.code, message: result.error.message });
    }
    return result.data;
  },
);
