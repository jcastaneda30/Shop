import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import type { AppStore } from './store';

type AppProvidersProps = {
  store: AppStore;
  children: ReactNode;
};

export function AppProviders({ store, children }: AppProvidersProps) {
  return <Provider store={store}>{children}</Provider>;
}
