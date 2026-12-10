import { productsReducer, initialProductsState } from './productsSlice';

describe('productsSlice', () => {
  it('starts with an idle list', () => {
    expect(productsReducer(undefined, { type: 'unknown' })).toEqual(initialProductsState);
    expect(initialProductsState.list).toEqual({ status: 'idle', page: null, error: null, requestId: null });
  });
});
