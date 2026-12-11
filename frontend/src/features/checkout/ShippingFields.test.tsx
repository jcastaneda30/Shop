import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShippingFields } from './ShippingFields';

const values = {
  recipientName: '',
  recipientPhone: '',
  addressLine1: 'Calle 123 # 45-67',
  addressLine2: '',
  city: 'Medellín',
  region: 'Antioquia',
  postalCode: '',
  country: 'CO' as const,
};

describe('ShippingFields', () => {
  it('renders the delivery inputs with their autocomplete', () => {
    render(
      <ShippingFields values={values} errors={{}} onChange={jest.fn()} onBlur={jest.fn()} onCopyFromCustomer={jest.fn()} />,
    );

    expect(screen.getByRole('group', { name: 'Delivery' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Address' })).toHaveAttribute('autocomplete', 'address-line1');
    expect(screen.getByRole('textbox', { name: 'Apartment, suite (optional)' })).toHaveAttribute(
      'autocomplete',
      'address-line2',
    );
    expect(screen.getByRole('textbox', { name: 'City' })).toHaveAttribute('autocomplete', 'address-level2');
    expect(screen.getByRole('textbox', { name: 'Department' })).toHaveAttribute('autocomplete', 'address-level1');
    expect(screen.getByRole('textbox', { name: 'Postal code (optional)' })).toHaveAttribute('autocomplete', 'postal-code');
    expect(screen.getByRole('textbox', { name: 'Recipient name' })).toHaveAttribute('autocomplete', 'shipping name');
    expect(screen.getByRole('textbox', { name: 'Recipient phone' })).toHaveAttribute('autocomplete', 'shipping tel');
    expect(screen.getByText('Colombia')).toBeInTheDocument();
  });

  it('reports changes, blur and the copy from the customer', async () => {
    const onChange = jest.fn();
    const onBlur = jest.fn();
    const onCopyFromCustomer = jest.fn();
    render(
      <ShippingFields
        values={values}
        errors={{ city: 'Enter 2 to 100 characters' }}
        onChange={onChange}
        onBlur={onBlur}
        onCopyFromCustomer={onCopyFromCustomer}
      />,
    );

    await userEvent.type(screen.getByRole('textbox', { name: 'Postal code (optional)' }), '0');
    await userEvent.tab();
    await userEvent.click(screen.getByRole('button', { name: 'Same as customer' }));

    expect(onChange).toHaveBeenCalledWith('postalCode', '0');
    expect(onBlur).toHaveBeenCalledWith('postalCode');
    expect(onCopyFromCustomer).toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'City' })).toHaveAccessibleDescription('Enter 2 to 100 characters');
  });
});
