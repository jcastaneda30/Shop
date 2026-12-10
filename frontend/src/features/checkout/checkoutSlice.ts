import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AsyncStatus, SerializableError } from '@/lib/asyncState';
import type { CustomerDraft, ShippingAddressDraft } from '@/lib/formValidation';
import type { CheckoutConfig, CustomerInput, TransactionStatus } from '@/services/apiTypes';
import { fetchCheckoutConfig, registerCustomer, tokenizeCard } from './checkoutThunks';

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
  // The customer data the backend already has, to skip registering the same data twice.
  registeredCustomer: CustomerInput | null;
  config: {
    status: AsyncStatus;
    data: CheckoutConfig | null;
    error: SerializableError | null;
    // The latest request: answers from older ones are ignored.
    requestId: string | null;
  };
  // Only the brand and last four digits, for the summary. Never the card or the token.
  tokenization: {
    status: AsyncStatus;
    error: SerializableError | null;
    card: { brand: string; lastFour: string } | null;
  };
  // Set when a refresh dropped the in-memory token: the customer types the card again.
  cardReentryRequired: boolean;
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
  registeredCustomer: null,
  config: { status: 'idle', data: null, error: null, requestId: null },
  tokenization: { status: 'idle', error: null, card: null },
  cardReentryRequired: false,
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
        state.registeredCustomer = action.payload.submitted;
      })
      .addCase(registerCustomer.rejected, (state, action) => {
        state.registration = {
          status: 'failed',
          error: action.payload ?? { code: 'UNKNOWN_ERROR', message: 'Something went wrong.' },
        };
      })
      .addCase(fetchCheckoutConfig.pending, (state, action) => {
        // The previous data stays visible while it refreshes.
        state.config = { ...state.config, status: 'loading', error: null, requestId: action.meta.requestId };
      })
      .addCase(fetchCheckoutConfig.fulfilled, (state, action) => {
        if (state.config.requestId !== action.meta.requestId) return;
        state.config = { status: 'succeeded', data: action.payload, error: null, requestId: null };
      })
      .addCase(fetchCheckoutConfig.rejected, (state, action) => {
        if (state.config.requestId !== action.meta.requestId) return;
        state.config = {
          status: 'failed',
          data: null,
          error: action.payload ?? { code: 'UNKNOWN_ERROR', message: 'Something went wrong.' },
          requestId: null,
        };
      })
      .addCase(tokenizeCard.pending, (state) => {
        state.tokenization = { status: 'loading', error: null, card: null };
        state.cardReentryRequired = false;
      })
      .addCase(tokenizeCard.fulfilled, (state, action) => {
        state.tokenization = { status: 'succeeded', error: null, card: action.payload };
        state.step = 'summary';
      })
      .addCase(tokenizeCard.rejected, (state, action) => {
        state.tokenization = {
          status: 'failed',
          error: action.payload ?? { code: 'TOKENIZATION_FAILED', message: 'We could not verify your card.' },
          card: null,
        };
      });
  },
});

export const { startCheckout, goToStep, saveCustomer, saveShippingAddress, customerRegistered, resetCheckout } =
  checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;
