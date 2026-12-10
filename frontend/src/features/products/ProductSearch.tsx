import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';

export const SEARCH_DEBOUNCE_MS = 300;

type ProductSearchProps = {
  value: string;
  onSearch: (search: string) => void;
};

export function ProductSearch({ value, onSearch }: ProductSearchProps) {
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);

  // The value can change from outside (back button, a link); follow it without remounting,
  // so the input keeps its focus while the customer types.
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }

  useEffect(() => {
    if (text === value) {
      return undefined;
    }
    const timer = setTimeout(() => onSearch(text), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, value, onSearch]);

  return (
    <div className="relative md:max-w-sm">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <label htmlFor="product-search" className="sr-only">
        Search products
      </label>
      <Input
        id="product-search"
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search products"
        className="h-10 pl-8"
        maxLength={100}
      />
    </div>
  );
}
