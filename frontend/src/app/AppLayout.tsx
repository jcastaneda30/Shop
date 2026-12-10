import { Link, Outlet } from 'react-router';
import { useCheckoutRecovery } from '@/features/checkout/useCheckoutRecovery';

export function AppLayout() {
  useCheckoutRecovery();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center px-4">
          <Link to="/" className="font-heading text-lg font-semibold">
            Shop
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
