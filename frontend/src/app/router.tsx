import { createBrowserRouter, type RouteObject } from 'react-router';
import { ProductListPage } from '@/features/products/ProductListPage';
import { ProductPage } from '@/features/products/ProductPage';
import { AppLayout } from './AppLayout';
import { NotFoundPage } from './NotFoundPage';

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <ProductListPage /> },
      { path: '/products/:productId', element: <ProductPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export function createAppRouter() {
  return createBrowserRouter(routes);
}
