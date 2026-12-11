import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Input } from './input';

describe('Input', () => {
  it('renders an input that forwards its props', async () => {
    render(<Input aria-label="Search" type="search" placeholder="Search products" className="pl-8" />);
    const input = screen.getByRole('searchbox', { name: 'Search' });
    expect(input).toHaveAttribute('data-slot', 'input');
    expect(input).toHaveAttribute('placeholder', 'Search products');
    expect(input).toHaveClass('pl-8');

    await userEvent.type(input, 'head');
    expect(input).toHaveValue('head');
  });

  it('marks itself invalid with aria-invalid', () => {
    render(<Input aria-label="Email" aria-invalid="true" />);
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('aria-invalid', 'true');
  });
});
