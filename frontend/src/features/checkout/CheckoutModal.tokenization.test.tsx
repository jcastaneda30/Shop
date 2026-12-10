import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProductPage } from '@/features/products/ProductPage';
import { customerFixture, productFixture } from '@/services/fixtures';
import { createTestStore, ok } from '@/test/fakeApi';
import { renderRoutes } from '@/test/render';
import { tokenizeCard } from './tokenizeCard';

jest.mock('./tokenizeCard');

const tokenizeCardMock = jest.mocked(tokenizeCard);

async function type(name: string, value: string) {
  await userEvent.type(screen.getByRole('textbox', { name }), value);
}

describe('CheckoutModal when tokenization fails', () => {
  it('clears the card, shows an alert and stays on the form', async () => {
    tokenizeCardMock.mockRejectedValue(new Error('gateway down'));
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    const { store, api } = createTestStore();
    api.getProduct.mockResolvedValue(ok(productFixture));
    api.registerCustomer.mockResolvedValue(ok(customerFixture, 201));
    renderRoutes([{ path: '/products/:productId', element: <ProductPage /> }], {
      path: `/products/${productFixture.id}`,
      store,
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Pay with credit card' }));
    await type('Full name', 'Jane Doe');
    await type('Email', 'jane@example.com');
    await type('Phone', '+573001234567');
    await userEvent.click(screen.getByRole('button', { name: 'Same as customer' }));
    await type('Address', 'Calle 123 # 45-67');
    await type('City', 'Medellín');
    await type('Department', 'Antioquia');
    await type('Card number', '4242424242424242');
    await type('Expiration (MM/YY)', '1229');
    await type('CVC', '123');
    await type('Name on the card', 'Jane Doe');

    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We could not verify your card. Check the data or try another card.',
    );
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Card number' })).toHaveValue(''));
    expect(screen.getByRole('textbox', { name: 'Expiration (MM/YY)' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'CVC' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Name on the card' })).toHaveValue('');
    expect(store.getState().checkout.step).toBe('form');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(unhandled).not.toHaveBeenCalled();
    process.off('unhandledRejection', unhandled);
  });
});
