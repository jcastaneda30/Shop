import { customerFixture, customerInputFixture } from '@/services/fixtures';
import { createTestStore, fail, ok } from '@/test/fakeApi';
import { saveCustomer } from './checkoutSlice';
import { registerCustomer } from './checkoutThunks';

function storeWithCustomer() {
  const { store, api, vault } = createTestStore();
  store.dispatch(saveCustomer({ fullName: ' Jane Doe ', email: ' jane@example.com', phone: '+573001234567 ' }));
  return { store, api, vault };
}

describe('registerCustomer', () => {
  it('sends the trimmed customer and stores the returned id', async () => {
    const { store, api } = storeWithCustomer();
    api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));

    const result = await store.dispatch(registerCustomer());

    expect(result.meta.requestStatus).toBe('fulfilled');
    expect(api.registerCustomer).toHaveBeenCalledWith(customerInputFixture);
    expect(store.getState().checkout.customerId).toBe(customerFixture.id);
    expect(store.getState().checkout.registration).toEqual({ status: 'succeeded', error: null });
  });

  it('stores the error with its details', async () => {
    const { store, api } = storeWithCustomer();
    api.registerCustomer.mockResolvedValue(
      fail({ code: 'VALIDATION_ERROR', message: 'Invalid', details: { fields: ['email'] } }),
    );

    const result = await store.dispatch(registerCustomer());

    expect(result.meta.requestStatus).toBe('rejected');
    expect(store.getState().checkout.registration).toEqual({
      status: 'failed',
      error: { code: 'VALIDATION_ERROR', message: 'Invalid', details: { fields: ['email'] } },
    });
    expect(store.getState().checkout.customerId).toBeNull();
  });

  it('sends a single request while one is in flight', async () => {
    const { store, api } = storeWithCustomer();
    api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));

    await Promise.all([store.dispatch(registerCustomer()), store.dispatch(registerCustomer())]);

    expect(api.registerCustomer).toHaveBeenCalledTimes(1);
  });

  it('does nothing without customer data', async () => {
    const { store, api } = createTestStore();

    await store.dispatch(registerCustomer());

    expect(api.registerCustomer).not.toHaveBeenCalled();
  });
});
