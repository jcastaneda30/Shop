import { combineReducers } from '@reduxjs/toolkit';
import { checkoutReducer } from '@/features/checkout/checkoutSlice';

export const rootReducer = combineReducers({
  checkout: checkoutReducer,
});

export type RootState = ReturnType<typeof rootReducer>;
