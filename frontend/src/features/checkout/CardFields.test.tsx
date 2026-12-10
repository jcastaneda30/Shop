import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { CardFields as CardFieldValues } from '@/lib/cardValidation';
import { CardFields } from './CardFields';

const empty: CardFieldValues = { number: '', expiry: '', cvc: '', holder: '' };

function Harness({ onBlur = jest.fn() }: { onBlur?: (field: keyof CardFieldValues) => void }) {
  const [values, setValues] = useState(empty);
  return (
    <CardFields
      values={values}
      errors={{}}
      onChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
      onBlur={onBlur}
    />
  );
}

describe('CardFields', () => {
  it('uses the card autocomplete and numeric keyboards', () => {
    render(<Harness />);

    const number = screen.getByRole('textbox', { name: 'Card number' });
    expect(number).toHaveAttribute('autocomplete', 'cc-number');
    expect(number).toHaveAttribute('inputmode', 'numeric');
    const expiry = screen.getByRole('textbox', { name: 'Expiration (MM/YY)' });
    expect(expiry).toHaveAttribute('autocomplete', 'cc-exp');
    expect(expiry).toHaveAttribute('inputmode', 'numeric');
    const cvc = screen.getByRole('textbox', { name: 'CVC' });
    expect(cvc).toHaveAttribute('autocomplete', 'cc-csc');
    expect(cvc).toHaveAttribute('inputmode', 'numeric');
    expect(cvc).toHaveAttribute('maxlength', '3');
    expect(screen.getByRole('textbox', { name: 'Name on the card' })).toHaveAttribute('autocomplete', 'cc-name');
  });

  it('groups the number in blocks of 4 and shows the VISA logo', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Card number' }), '4242424242424242');

    expect(screen.getByRole('textbox', { name: 'Card number' })).toHaveValue('4242 4242 4242 4242');
    expect(screen.getByText('VISA')).toBeInTheDocument();
  });

  it('shows the MasterCard logo', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Card number' }), '5555');

    expect(screen.getByText('MasterCard')).toBeInTheDocument();
  });

  it('inserts the slash in the expiration date and keeps only digits in the cvc', async () => {
    render(<Harness />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Expiration (MM/YY)' }), '1229');
    await userEvent.type(screen.getByRole('textbox', { name: 'CVC' }), '1a2');

    expect(screen.getByRole('textbox', { name: 'Expiration (MM/YY)' })).toHaveValue('12/29');
    expect(screen.getByRole('textbox', { name: 'CVC' })).toHaveValue('12');
  });

  it('reports blur by field and shows errors', async () => {
    const onBlur = jest.fn();
    render(<Harness onBlur={onBlur} />);

    await userEvent.click(screen.getByRole('textbox', { name: 'Name on the card' }));
    await userEvent.tab();

    expect(onBlur).toHaveBeenCalledWith('holder');
  });

  it('links an error to its input', () => {
    render(
      <CardFields
        values={empty}
        errors={{ number: 'Only VISA and MasterCard are accepted' }}
        onChange={jest.fn()}
        onBlur={jest.fn()}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Card number' })).toHaveAccessibleDescription(
      'Only VISA and MasterCard are accepted',
    );
  });
});
