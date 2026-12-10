import { render, screen } from '@testing-library/react';
import App from './App';

describe('App', () => {
  it('renders the shop title', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Shop' })).toBeInTheDocument();
  });

  it('renders the pay with credit card button', () => {
    render(<App />);
    expect(
      screen.getByRole('button', { name: 'Pay with credit card' }),
    ).toBeInTheDocument();
  });
});
