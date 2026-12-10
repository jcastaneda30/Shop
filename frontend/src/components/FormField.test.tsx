import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormField } from './FormField';

describe('FormField', () => {
  it('renders a labelled input that reports changes and blur', async () => {
    const onChange = jest.fn();
    const onBlur = jest.fn();
    render(<FormField id="email" label="Email" value="" onChange={onChange} onBlur={onBlur} autoComplete="email" />);

    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAttribute('autocomplete', 'email');
    expect(input).not.toHaveAttribute('aria-invalid');
    await userEvent.type(input, 'j');
    await userEvent.tab();

    expect(onChange).toHaveBeenCalledWith('j');
    expect(onBlur).toHaveBeenCalled();
  });

  it('links the error to the input', () => {
    render(<FormField id="email" label="Email" value="x" onChange={jest.fn()} error="Enter a valid email" />);

    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email');
  });

  it('shows an optional marker', () => {
    render(<FormField id="line2" label="Apartment" optional value="" onChange={jest.fn()} />);

    expect(screen.getByRole('textbox', { name: 'Apartment (optional)' })).toBeInTheDocument();
  });
});
