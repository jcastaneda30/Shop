import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CustomerFields } from './CustomerFields';

const values = { fullName: 'Jane Doe', email: 'jane@example.com', phone: '+573001234567' };

describe('CustomerFields', () => {
  it('renders the customer inputs with their autocomplete', () => {
    render(<CustomerFields values={values} errors={{}} onChange={jest.fn()} onBlur={jest.fn()} />);

    expect(screen.getByRole('group', { name: 'Customer' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Full name' })).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByRole('textbox', { name: 'Phone' })).toHaveAttribute('autocomplete', 'tel');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveValue('jane@example.com');
  });

  it('reports changes and blur by field', async () => {
    const onChange = jest.fn();
    const onBlur = jest.fn();
    render(<CustomerFields values={{ ...values, phone: '' }} errors={{}} onChange={onChange} onBlur={onBlur} />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Phone' }), '3');
    await userEvent.tab();

    expect(onChange).toHaveBeenCalledWith('phone', '3');
    expect(onBlur).toHaveBeenCalledWith('phone');
  });

  it('shows the errors it receives', () => {
    render(
      <CustomerFields values={values} errors={{ email: 'Enter a valid email' }} onChange={jest.fn()} onBlur={jest.fn()} />,
    );

    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAccessibleDescription('Enter a valid email');
  });
});
