import {
  checkoutReducer,
  goToStep,
  initialCheckoutState,
  resetCheckout,
  startCheckout,
  type CheckoutState,
} from './checkoutSlice';

const productId = '6f1c1f9e-6f5e-4a51-9a59-3d2b6a3c1e11';

const inProgressState: CheckoutState = {
  step: 'paying',
  productId,
  quantity: 2,
  customerId: '0b8e7d0c-1b0e-4a8e-9a43-55f8c3f7a001',
  customer: { fullName: 'Jane Doe', email: 'jane@example.com', phone: '+573001234567' },
  shippingAddress: {
    recipientName: 'Jane Doe',
    recipientPhone: '+573001234567',
    addressLine1: 'Calle 123 # 45-67',
    addressLine2: '',
    city: 'Medellín',
    region: 'Antioquia',
    postalCode: '',
    country: 'CO',
  },
  transaction: { id: '9d3c2b1a-7e6f-4d5c-8b4a-3f2e1d0c9b8a', status: 'PENDING' },
  idempotencyKey: '3b241101-e2bb-4255-8caf-4136c566a962',
};

describe('checkoutSlice', () => {
  it('starts idle with no product, customer or transaction', () => {
    expect(checkoutReducer(undefined, { type: 'unknown' })).toEqual(initialCheckoutState);
    expect(initialCheckoutState).toMatchObject({
      step: 'idle',
      productId: null,
      quantity: 1,
      customerId: null,
      customer: null,
      shippingAddress: null,
      transaction: null,
      idempotencyKey: null,
    });
  });

  it('startCheckout stores the product and quantity and opens the form', () => {
    const state = checkoutReducer(initialCheckoutState, startCheckout({ productId, quantity: 3 }));

    expect(state).toMatchObject({ step: 'form', productId, quantity: 3 });
  });

  it('startCheckout keeps the customer data of an earlier purchase', () => {
    const earlier = { ...inProgressState, step: 'idle' as const, transaction: null, idempotencyKey: null };

    const state = checkoutReducer(earlier, startCheckout({ productId, quantity: 1 }));

    expect(state.customer).toEqual(inProgressState.customer);
    expect(state.shippingAddress).toEqual(inProgressState.shippingAddress);
    expect(state.customerId).toBe(inProgressState.customerId);
  });

  it('goToStep moves to the given step', () => {
    const state = checkoutReducer(initialCheckoutState, goToStep('summary'));

    expect(state.step).toBe('summary');
  });

  it('resetCheckout clears the purchase and keeps the customer and shipping data', () => {
    const state = checkoutReducer(inProgressState, resetCheckout());

    expect(state).toEqual({
      ...initialCheckoutState,
      customerId: inProgressState.customerId,
      customer: inProgressState.customer,
      shippingAddress: inProgressState.shippingAddress,
    });
  });
});
