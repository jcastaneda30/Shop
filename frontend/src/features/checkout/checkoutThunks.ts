import { createAppAsyncThunk } from '@/app/hooks';
import type { CardFields } from '@/lib/cardValidation';
import { toShippingAddress, trimCustomer } from '@/lib/formValidation';
import { classifyPaymentError } from '@/lib/paymentErrors';
import { isFinalStatus } from '@/lib/transactionStatus';
import type { TransactionSnapshot } from './checkoutSlice';
import type { CheckoutConfig, CustomerInput, Quote } from '@/services/apiTypes';

export type RegisteredCustomer = { id: string; submitted: CustomerInput };

function sameCustomer(left: CustomerInput, right: CustomerInput): boolean {
  return left.fullName === right.fullName && left.email === right.email && left.phone === right.phone;
}

export const registerCustomer = createAppAsyncThunk<RegisteredCustomer, void>(
  'checkout/registerCustomer',
  async (_: void, { getState, extra, rejectWithValue }) => {
    // The condition below guarantees the customer is present.
    const { customer, customerId, registeredCustomer } = getState().checkout;
    if (!customer) {
      return rejectWithValue({ code: 'CUSTOMER_MISSING', message: 'There is no customer to register.' });
    }
    const submitted = trimCustomer(customer);
    // A retry after a failed tokenization must not create the same customer again.
    if (customerId && registeredCustomer && sameCustomer(registeredCustomer, submitted)) {
      return { id: customerId, submitted };
    }
    const result = await extra.api.registerCustomer(submitted);
    if (!result.ok) {
      const { code, message, details } = result.error;
      return rejectWithValue({ code, message, ...(details ? { details } : {}) });
    }
    return { id: result.data.id, submitted };
  },
  {
    // A double click on submit sends one request.
    condition: (_, { getState }) => {
      const { checkout } = getState();
      return checkout.customer !== null && checkout.registration.status !== 'loading';
    },
  },
);

export const fetchCheckoutConfig = createAppAsyncThunk<CheckoutConfig, void>(
  'checkout/fetchConfig',
  async (_: void, { extra, rejectWithValue }) => {
    const result = await extra.api.getCheckoutConfig();
    if (!result.ok) {
      const { code, message } = result.error;
      return rejectWithValue({ code, message });
    }
    return result.data;
  },
  {
    // Fetched on every modal open so fees and acceptance tokens never go stale; one at a time.
    condition: (_, { getState }) => getState().checkout.config.status !== 'loading',
  },
);

export type QuoteRequest = { productId: string; quantity: number };

// The quote is the only source of amounts: the frontend shows it and never recomputes it.
export const fetchQuote = createAppAsyncThunk<Quote, QuoteRequest>(
  'checkout/fetchQuote',
  async ({ productId, quantity }, { extra, rejectWithValue }) => {
    const result = await extra.api.getQuote(productId, quantity);
    if (!result.ok) {
      const { code, message, details } = result.error;
      return rejectWithValue({ code, message, ...(details ? { details } : {}) });
    }
    return result.data;
  },
);

export type TokenizedCard = { brand: string; lastFour: string };

const TOKENIZATION_FAILED = {
  code: 'TOKENIZATION_FAILED',
  message: 'We could not verify your card. Check the data or try another card.',
};

// The card fields are the argument: RTK keeps it in `meta.arg` of the actions (never in the state),
// so the store redacts it for the dev tools and nothing here logs it.
export const tokenizeCard = createAppAsyncThunk<TokenizedCard, CardFields>(
  'checkout/tokenizeCard',
  async (card, { dispatch, getState, extra, rejectWithValue }) => {
    // An older token must never outlive a new attempt, whatever its result.
    extra.cardTokenVault.clear();
    // The form keeps Continue disabled while the config loads, so here it is loaded or failed:
    // retry a failed load instead of using nothing.
    const current = getState().checkout.config;
    let config = current.status === 'succeeded' ? current.data : null;
    if (!config) {
      const loaded = await dispatch(fetchCheckoutConfig());
      if (!fetchCheckoutConfig.fulfilled.match(loaded)) return rejectWithValue(TOKENIZATION_FAILED);
      config = loaded.payload;
    }
    try {
      const result = await extra.paymentGateway.tokenizeCard(card, config.publicKey);
      if (!result.ok) return rejectWithValue(TOKENIZATION_FAILED);
      // The token goes to the in-memory vault only.
      extra.cardTokenVault.set(result.data.token);
      return { brand: result.data.brand, lastFour: result.data.lastFour };
    } catch {
      // The error is dropped on purpose: it could echo the request.
      return rejectWithValue(TOKENIZATION_FAILED);
    }
  },
  {
    // A double submit while a tokenization is pending sends one gateway call.
    condition: (_, { getState }) => getState().checkout.tokenization.status !== 'loading',
  },
);

const PAYMENT_UNAVAILABLE = { code: 'PAYMENT_UNAVAILABLE', message: 'We could not prepare the payment. Edit your details and try again.' };

export const payTransaction = createAppAsyncThunk<TransactionSnapshot, void>(
  'checkout/payTransaction',
  async (_: void, { getState, extra, rejectWithValue }) => {
    const { productId, quantity, customerId, shippingAddress, idempotencyKey, config } = getState().checkout;
    const token = extra.cardTokenVault.get();
    if (!token) {
      return rejectWithValue({ code: 'CARD_TOKEN_MISSING', message: 'Enter your card again.' });
    }
    if (!productId || !customerId || !shippingAddress || !idempotencyKey || !config.data) {
      return rejectWithValue(PAYMENT_UNAVAILABLE);
    }
    const { endUserPolicy, personalDataAuth } = config.data.acceptance;
    const result = await extra.api.createTransaction(
      {
        productId,
        quantity,
        customerId,
        shippingAddress: toShippingAddress(shippingAddress),
        payment: {
          cardToken: token,
          installments: 1,
          acceptanceToken: endUserPolicy.acceptanceToken,
          personalDataAuthToken: personalDataAuth.acceptanceToken,
        },
      },
      idempotencyKey,
    );
    if (result.ok) {
      // The token is single use and has been used.
      extra.cardTokenVault.clear();
      return { id: result.data.id, status: result.data.status };
    }
    const { code, message, details } = result.error;
    // When the outcome is unknown the request may not have arrived: keep the token for the retry.
    if (classifyPaymentError(code) !== 'retryable') extra.cardTokenVault.clear();
    return rejectWithValue({ code, message, ...(details ? { details } : {}) });
  },
  {
    // A double click sends one payment; a payment already created is never created again.
    condition: (_, { getState }) => {
      const { payment, transaction, config } = getState().checkout;
      if (payment.status === 'loading' || !config.data) return false;
      return !transaction || isFinalStatus(transaction.status);
    },
  },
);
