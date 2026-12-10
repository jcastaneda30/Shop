import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MAX_QUANTITY, maxQuantityFor } from './quantityLimits';
import { QuantitySelector } from './QuantitySelector';

function Harness({ stock, initial = 1 }: { stock: number; initial?: number }) {
  const [quantity, setQuantity] = useState(initial);
  return <QuantitySelector quantity={quantity} stock={stock} onChange={setQuantity} />;
}

describe('maxQuantityFor', () => {
  it('is the stock when it is below the contract maximum', () => {
    expect(maxQuantityFor(3)).toBe(3);
  });

  it('is never above the contract maximum of 10', () => {
    expect(MAX_QUANTITY).toBe(10);
    expect(maxQuantityFor(50)).toBe(10);
  });

  it('is 0 without stock', () => {
    expect(maxQuantityFor(0)).toBe(0);
  });
});

describe('QuantitySelector', () => {
  it('increases and decreases the quantity', async () => {
    render(<Harness stock={5} />);

    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    expect(screen.getByRole('status', { name: 'Quantity' })).toHaveTextContent('3');

    await userEvent.click(screen.getByRole('button', { name: 'Decrease quantity' }));
    expect(screen.getByRole('status', { name: 'Quantity' })).toHaveTextContent('2');
  });

  it('disables minus at 1 and plus at the stock', async () => {
    render(<Harness stock={2} />);

    expect(screen.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));

    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
    expect(screen.getByRole('status', { name: 'Quantity' })).toHaveTextContent('2');
  });

  it('never goes above 10 even with more stock', async () => {
    render(<Harness stock={50} initial={9} />);

    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));

    expect(screen.getByRole('status', { name: 'Quantity' })).toHaveTextContent('10');
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
  });

  it('is disabled without stock', () => {
    render(<Harness stock={0} />);

    expect(screen.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
  });
});
