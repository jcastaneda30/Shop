import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AsyncStatus, SerializableError } from '@/lib/asyncState';
import type { CustomerDraft, ShippingAddressDraft } from '@/lib/formValidation';
import { classifyPaymentError } from '@/lib/paymentErrors';
import { isFinalStatus } from '@/lib/transactionStatus';
import type { CheckoutConfig, CustomerInput, Quote, Transaction, TransactionStatus } from '@/services/apiTypes';
import { fetchCheckoutConfig, fetchQuote, fetchTransactionResult, payTransaction, pollTransaction, registerCustomer, tokenizeCard } from './checkoutThunks';
import { pollAttempted } from './pollActions';


export type CheckoutStep = 'idle' | 'form' | 'summary' | 'paying' | 'result';

export type { CustomerDraft, ShippingAddressDraft };

export type TransactionSnapshot = {
  id: string;
  status: TransactionStatus;
};

export type TermName = 'endUserPolicy' | 'personalDataAuth';
export type AcceptedTerms = Record<TermName, boolean>;

const idleQuote: CheckoutState['quote'] = { status: 'idle', data: null, error: null, requestId: null };

const noTermsAccepted: AcceptedTerms = { endUserPolicy: false, personalDataAuth: false };

export type CheckoutState = {
  step: CheckoutStep;
  productId: string | null;
  quantity: number;
  customerId: string | null;
  customer: CustomerDraft | null;
  shippingAddress: ShippingAddressDraft | null;
  transaction: TransactionSnapshot | null;
  // The full final transaction, for the result screen. Not persisted: after a refresh it is fetched again.
  result: Transaction | null;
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
  quote: { status: AsyncStatus; data: Quote | null; error: SerializableError | null; requestId: string | null };
  // The two checkboxes of the summary. Not persisted: the customer accepts again on each summary.
  acceptedTerms: AcceptedTerms;
  // The POST /transactions request. Not persisted.
  payment: { status: AsyncStatus; error: SerializableError | null };
  // GET /transactions/:id polling. Not persisted: after a refresh it starts again from zero.
  // `requestId` is the running poll; answers from older ones are ignored.
  polling: { attempts: number; exhausted: boolean; requestId: string | null };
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
  result: null,
  idempotencyKey: null,
  registration: { status: 'idle', error: null },
  registeredCustomer: null,
  config: { status: 'idle', data: null, error: null, requestId: null },
  tokenization: { status: 'idle', error: null, card: null },
  quote: idleQuote,
  acceptedTerms: noTermsAccepted,
  payment: { status: 'idle', error: null },
  polling: { attempts: 0, exhausted: false, requestId: null },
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
      // A new purchase starts clean: any earlier outcome and its key are dropped.
      state.transaction = null;
      state.result = null;
      state.quote = idleQuote;
      // A new purchase gets a new Idempotency-Key.
      state.idempotencyKey = null;
      state.payment = { status: 'idle', error: null };
    },
    goToStep(state, action: PayloadAction<CheckoutStep>) {
      state.step = action.payload;
      state.acceptedTerms = noTermsAccepted;
      if (action.payload === 'form' || action.payload === 'idle') state.payment = { status: 'idle', error: null };
      // Leaving the summary drops its quote, so an old error or amount never shows on the next open.
      if (action.payload !== 'summary') state.quote = idleQuote;
    },
    termAccepted(state, action: PayloadAction<{ term: TermName; accepted: boolean }>) {
      state.acceptedTerms[action.payload.term] = action.payload.accepted;
    },
    // The key is generated by the caller (reducers stay pure) and the first one is kept,
    // so every retry of the same payment sends the same Idempotency-Key. It is dropped when the
    // payment is settled (final status or an answer from the backend) or a new checkout starts.
    idempotencyKeyCreated(state, action: PayloadAction<string>) {
      state.idempotencyKey ??= action.payload;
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
    // Back to the product page after the result: the completed purchase is dropped, but the
    // customer and delivery data are kept for the next one.
    finishCheckout(state) {
      state.step = 'idle';
      state.transaction = null;
      state.result = null;
      state.idempotencyKey = null;
      state.quote = idleQuote;
      state.payment = { status: 'idle', error: null };
      state.acceptedTerms = noTermsAccepted;
      state.polling = { attempts: 0, exhausted: false, requestId: null };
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
      .addCase(fetchQuote.pending, (state, action) => {
        state.quote = { status: 'loading', data: null, error: null, requestId: action.meta.requestId };
      })
      .addCase(fetchQuote.fulfilled, (state, action) => {
        if (state.quote.requestId !== action.meta.requestId) return;
        state.quote = { status: 'succeeded', data: action.payload, error: null, requestId: null };
      })
      .addCase(fetchQuote.rejected, (state, action) => {
        if (state.quote.requestId !== action.meta.requestId) return;
        state.quote = {
          status: 'failed',
          data: null,
          error: action.payload ?? { code: 'UNKNOWN_ERROR', message: 'Something went wrong.' },
          requestId: null,
        };
      })
      .addCase(payTransaction.pending, (state) => {
        state.payment = { status: 'loading', error: null };
      })
      .addCase(payTransaction.fulfilled, (state, action) => {
        state.payment = { status: 'succeeded', error: null };
        state.transaction = { id: action.payload.id, status: action.payload.status };
        state.result = action.payload;
        if (isFinalStatus(action.payload.status)) {
          state.step = 'result';
          state.idempotencyKey = null;
        } else {
          state.step = 'paying';
        }
      })
      .addCase(payTransaction.rejected, (state, action) => {
        const error = action.payload ?? { code: 'UNKNOWN_ERROR', message: 'Something went wrong.' };
        if (error.code === 'CARD_TOKEN_MISSING') {
          state.payment = { status: 'idle', error: null };
          state.step = 'form';
          state.acceptedTerms = noTermsAccepted;
          state.quote = idleQuote;
          state.cardReentryRequired = true;
          return;
        }
        // The key already belongs to a transaction: follow it (the progress view polls it) instead of paying again.
        const existingId = error.code === 'IDEMPOTENCY_KEY_REUSED' ? error.details?.transactionId : undefined;
        if (typeof existingId === 'string') {
          state.payment = { status: 'idle', error: null };
          state.transaction = { id: existingId, status: 'PENDING' };
          state.step = 'paying';
          return;
        }
        state.payment = { status: 'failed', error };
        // Only an answer that stored nothing ends the attempt; otherwise the retry reuses the key.
        if (classifyPaymentError(error.code) === 'settled') state.idempotencyKey = null;
      })
      .addCase(pollTransaction.pending, (state, action) => {
        state.polling = { attempts: 0, exhausted: false, requestId: action.meta.requestId };
      })
      .addCase(pollAttempted, (state) => {
        state.polling.attempts += 1;
      })
      .addCase(pollTransaction.fulfilled, (state, action) => {
        if (state.polling.requestId !== action.meta.requestId) return;
        state.polling.requestId = null;
        if (action.payload.outcome === 'final') {
          state.transaction = { id: action.payload.transaction.id, status: action.payload.transaction.status };
          state.result = action.payload.transaction;
          state.step = 'result';
          state.idempotencyKey = null;
        } else if (action.payload.outcome === 'exhausted') {
          // Not a failure: the transaction stays PENDING.
          state.polling.exhausted = true;
        }
      })
      .addCase(pollTransaction.rejected, (state, action) => {
        if (state.polling.requestId === action.meta.requestId) state.polling.requestId = null;
      })
      .addCase(fetchTransactionResult.fulfilled, (state, action) => {
        if (state.transaction?.id !== action.payload.id) return;
        state.transaction = { id: action.payload.id, status: action.payload.status };
        state.result = action.payload;
        // The backend is the source of truth: a transaction that is not final yet is polled again.
        state.step = isFinalStatus(action.payload.status) ? 'result' : 'paying';
        if (isFinalStatus(action.payload.status)) state.idempotencyKey = null;
      })
      .addCase(tokenizeCard.pending, (state) => {
        state.tokenization = { status: 'loading', error: null, card: null };
        state.cardReentryRequired = false;
      })
      .addCase(tokenizeCard.fulfilled, (state, action) => {
        state.tokenization = { status: 'succeeded', error: null, card: action.payload };
        state.step = 'summary';
        state.quote = idleQuote;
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

export const { startCheckout, goToStep, termAccepted, idempotencyKeyCreated, saveCustomer, saveShippingAddress, customerRegistered, resetCheckout, finishCheckout } =
  checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;
