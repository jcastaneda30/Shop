import { render, screen } from '@testing-library/react';
import { CardBrandLogo } from './CardBrandLogo';

describe('CardBrandLogo', () => {
  it.each([
    ['visa', 'VISA'],
    ['mastercard', 'MasterCard'],
  ] as const)('shows the %s logo with its name as visible text', (brand, name) => {
    const { container } = render(<CardBrandLogo brand={brand} />);

    expect(screen.getByText(name)).toBeInTheDocument();
    const logo = container.querySelector('img');
    expect(logo).toHaveAttribute('aria-hidden', 'true');
    expect(logo).toHaveAttribute('alt', '');
    expect(logo).toHaveAttribute('width');
    expect(logo).toHaveAttribute('height');
  });

  it('shows nothing for an unknown brand', () => {
    const { container } = render(<CardBrandLogo brand="unknown" />);

    expect(container).toBeEmptyDOMElement();
  });
});
