import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AsyncStatus, SerializableError } from '@/lib/asyncState';
import type { CustomerDraft, ShippingAddressDraft } from '@/lib/formValidation';
import type { TransactionStatus } from '@/services/apiTypes';
import { registerCustomer } from './checkoutThunks';

export type CheckoutStep = 'idle' | 'form' | 'summary' | 'paying' | 'result';

export type { CustomerDraft, ShippingAddressDraft };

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
  // Not persisted from here on.
  registration: { status: AsyncStatus; error: SerializableError | null };
};

export const emptyCustomer: CustomerDraft = { fullName: '', email: '', phone: '' };

export const emptyShippingAddress: ShippingAddressDraft = {
  recipientName: '',
  recipientPhone: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  region: '',
  postalCode: '',
  country: 'CO',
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
  registration: { status: 'idle', error: null },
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
    saveCustomer(state, action: PayloadAction<Partial<CustomerDraft>>) {
      state.customer = { ...emptyCustomer, ...state.customer, ...action.payload };
    },
    saveShippingAddress(state, action: PayloadAction<Partial<ShippingAddressDraft>>) {
      state.shippingAddress = { ...emptyShippingAddress, ...state.shippingAddress, ...action.payload };
    },
    customerRegistered(state, action: PayloadAction<string>) {
      state.customerId = action.payload;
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
  extraReducers: (builder) => {
    builder
      .addCase(registerCustomer.pending, (state) => {
        state.registration = { status: 'loading', error: null };
      })
      .addCase(registerCustomer.fulfilled, (state, action) => {
        state.registration = { status: 'succeeded', error: null };
        state.customerId = action.payload.id;
      })
      .addCase(registerCustomer.rejected, (state, action) => {
        state.registration = {
          status: 'failed',
          error: action.payload ?? { code: 'UNKNOWN_ERROR', message: 'Something went wrong.' },
        };
      });
  },
});

export const { startCheckout, goToStep, saveCustomer, saveShippingAddress, customerRegistered, resetCheckout } =
  checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;
