import { RouterProvider, type createBrowserRouter } from 'react-router';
import { AppProviders } from '@/app/AppProviders';
import type { AppStore } from '@/app/store';

type AppProps = {
  store: AppStore;
  router: ReturnType<typeof createBrowserRouter>;
};

function App({ store, router }: AppProps) {
  return (
    <AppProviders store={store}>
      <RouterProvider router={router} />
    </AppProviders>
  );
}

export default App;
