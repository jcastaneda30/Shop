import { render } from '@testing-library/react';
import { Skeleton } from './skeleton';

describe('Skeleton', () => {
  it('renders a pulsing placeholder with the given class', () => {
    const { container } = render(<Skeleton className="aspect-square" />);
    const skeleton = container.firstElementChild;
    expect(skeleton).toHaveAttribute('data-slot', 'skeleton');
    expect(skeleton).toHaveClass('animate-pulse', 'aspect-square');
  });
});
