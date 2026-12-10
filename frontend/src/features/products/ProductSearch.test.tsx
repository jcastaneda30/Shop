import { act, render, screen } from '@testing-library/react';
import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { ProductSearch, SEARCH_DEBOUNCE_MS } from './ProductSearch';

describe('ProductSearch', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('starts with the given value', () => {
    render(<ProductSearch value="head" onSearch={jest.fn()} />);

    expect(screen.getByRole('searchbox', { name: 'Search products' })).toHaveValue('head');
  });

  it('calls onSearch once with the last value after the debounce', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const onSearch = jest.fn();
    render(<ProductSearch value="" onSearch={onSearch} />);

    await user.type(screen.getByRole('searchbox', { name: 'Search products' }), 'head');
    expect(onSearch).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    });

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith('head');
  });

  it('does not call onSearch when the value did not change', () => {
    const onSearch = jest.fn();
    render(<ProductSearch value="head" onSearch={onSearch} />);

    act(() => {
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    });

    expect(onSearch).not.toHaveBeenCalled();
  });

  it('keeps focus while the search is applied', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    function Harness() {
      const [value, setValue] = useState('');
      return <ProductSearch value={value} onSearch={setValue} />;
    }
    render(<Harness />);
    const input = screen.getByRole('searchbox', { name: 'Search products' });

    await user.type(input, 'head');
    act(() => {
      jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    });

    expect(screen.getByRole('searchbox', { name: 'Search products' })).toBe(input);
    expect(input).toHaveFocus();
  });

  it('follows a value changed from outside, for example with the back button', () => {
    const { rerender } = render(<ProductSearch value="head" onSearch={jest.fn()} />);

    rerender(<ProductSearch value="" onSearch={jest.fn()} />);

    expect(screen.getByRole('searchbox', { name: 'Search products' })).toHaveValue('');
  });
});
