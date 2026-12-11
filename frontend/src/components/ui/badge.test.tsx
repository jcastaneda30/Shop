import { render, screen } from '@testing-library/react';
import { Badge } from './badge';

describe('Badge', () => {
  it('renders a span with the default variant', () => {
    render(<Badge>New</Badge>);
    const badge = screen.getByText('New');
    expect(badge.tagName).toBe('SPAN');
    expect(badge).toHaveAttribute('data-variant', 'default');
  });

  it('applies the given variant and class', () => {
    render(
      <Badge variant="destructive" className="absolute">
        Out of stock
      </Badge>,
    );
    const badge = screen.getByText('Out of stock');
    expect(badge).toHaveAttribute('data-variant', 'destructive');
    expect(badge).toHaveClass('absolute');
  });

  it('renders its child element when asChild is set', () => {
    render(
      <Badge asChild variant="secondary">
        <a href="/">Home</a>
      </Badge>,
    );
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('data-slot', 'badge');
  });
});
