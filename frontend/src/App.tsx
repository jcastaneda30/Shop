import { CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';

function App() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 p-4">
      <h1 className="font-heading text-2xl font-semibold">Shop</h1>
      <Button size="lg" className="w-full">
        <CreditCard data-icon="inline-start" aria-hidden="true" />
        Pay with credit card
      </Button>
    </main>
  );
}

export default App;
