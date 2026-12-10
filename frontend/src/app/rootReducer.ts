import { combineReducers } from '@reduxjs/toolkit';
import { checkoutReducer } from '@/features/checkout/checkoutSlice';
import { productsReducer } from '@/features/products/productsSlice';

export const rootReducer = combineReducers({
  checkout: checkoutReducer,
  products: productsReducer,
});

export type RootState = ReturnType<typeof rootReducer>;
