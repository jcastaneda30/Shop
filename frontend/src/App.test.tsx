import { render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import App from './App';
import { useAppSelector } from './app/hooks';
import { routes } from './app/router';
import { createTestStore } from './test/fakeApi';

function createStoreWithPendingList() {
  const { store, api } = createTestStore();
  api.listProducts.mockReturnValue(new Promise(() => undefined));
  return store;
}

describe('App', () => {
  it('renders the router inside the store provider', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/'] });

    render(<App store={createStoreWithPendingList()} router={router} />);

    expect(await screen.findByRole('heading', { name: 'Products' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shop' })).toBeInTheDocument();
  });

  it('gives the routes access to the store', async () => {
    function CheckoutStep() {
      return <p>Step: {useAppSelector((state) => state.checkout.step)}</p>;
    }
    const router = createMemoryRouter([{ path: '/', element: <CheckoutStep /> }]);

    render(<App store={createStoreWithPendingList()} router={router} />);

    expect(await screen.findByText('Step: idle')).toBeInTheDocument();
  });
});
