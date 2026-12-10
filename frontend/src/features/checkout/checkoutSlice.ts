import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { TransactionStatus } from '@/services/apiTypes';

export type CheckoutStep = 'idle' | 'form' | 'summary' | 'paying' | 'result';

export type CustomerDraft = {
  fullName: string;
  email: string;
  phone: string;
};

// What the customer typed in the form. Optional fields are empty strings here and are
// left out of the request when they are empty.
export type ShippingAddressDraft = {
  recipientName: string;
  recipientPhone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
  country: 'CO';
};

export type TransactionSnapshot = {
  id: string;
  status: TransactionStatus;
};

export type CheckoutState = {
  step: CheckoutStep;
  productId: string | null;
  quantity: number;
  customerId: string | null;
  customer: CustomerDraft | null;
  shippingAddress: ShippingAddressDraft | null;
  transaction: TransactionSnapshot | null;
  idempotencyKey: string | null;
};

export const initialCheckoutState: CheckoutState = {
  step: 'idle',
  productId: null,
  quantity: 1,
  customerId: null,
  customer: null,
  shippingAddress: null,
  transaction: null,
  idempotencyKey: null,
};

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    startCheckout(state, action: PayloadAction<{ productId: string; quantity: number }>) {
      state.step = 'form';
      state.productId = action.payload.productId;
      state.quantity = action.payload.quantity;
    },
    goToStep(state, action: PayloadAction<CheckoutStep>) {
      state.step = action.payload;
    },
    resetCheckout(state) {
      return {
        ...initialCheckoutState,
        customerId: state.customerId,
        customer: state.customer,
        shippingAddress: state.shippingAddress,
      };
    },
  },
});

export const { startCheckout, goToStep, resetCheckout } = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;
