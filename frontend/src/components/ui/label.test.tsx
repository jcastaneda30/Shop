import { render, screen } from '@testing-library/react';
import { Label } from './label';

describe('Label', () => {
  it('labels its control', () => {
    render(
      <>
        <Label htmlFor="email" className="text-xs">
          Email
        </Label>
        <input id="email" />
      </>,
    );

    expect(screen.getByLabelText('Email')).toBe(document.getElementById('email'));
    expect(screen.getByText('Email')).toHaveAttribute('data-slot', 'label');
    expect(screen.getByText('Email')).toHaveClass('text-xs');
  });
});
