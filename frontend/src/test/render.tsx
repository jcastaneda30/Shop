// Test helper: renders routes inside the store provider with a memory router.
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { AppProviders } from '@/app/AppProviders';
import type { AppStore } from '@/app/store';
import { createTestStore } from './fakeApi';

export function renderRoutes(
  routes: RouteObject[],
  options: { path?: string; store?: AppStore } = {},
) {
  const store = options.store ?? createTestStore().store;
  const router = createMemoryRouter(routes, { initialEntries: [options.path ?? '/'] });
  const result = render(
    <AppProviders store={store}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...result, router, store };
}
