import { createAppAsyncThunk } from '@/app/hooks';
import { trimCustomer } from '@/lib/formValidation';

export const registerCustomer = createAppAsyncThunk(
  'checkout/registerCustomer',
  async (_: void, { getState, extra, rejectWithValue }) => {
    // The condition below guarantees the customer is present.
    const customer = getState().checkout.customer;
    if (!customer) {
      return rejectWithValue({ code: 'CUSTOMER_MISSING', message: 'There is no customer to register.' });
    }
    const result = await extra.api.registerCustomer(trimCustomer(customer));
    if (!result.ok) {
      const { code, message, details } = result.error;
      return rejectWithValue({ code, message, ...(details ? { details } : {}) });
    }
    return result.data;
  },
  {
    // A double click on submit sends one request.
    condition: (_, { getState }) => {
      const { checkout } = getState();
      return checkout.customer !== null && checkout.registration.status !== 'loading';
    },
  },
);
