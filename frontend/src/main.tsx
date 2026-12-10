import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { loadPersistedState, persistStore } from './app/persistence/persistedState';
import { createAppRouter } from './app/router';
import { createAppStore } from './app/store';
import { createApiClient } from './services/apiClient';

const api = createApiClient(import.meta.env.VITE_API_URL ?? 'http://localhost:3000', (input, init) =>
  fetch(input, init),
);

// FE-04 replaces this placeholder with the in-memory card token vault.
const cardTokenVault = { get: () => null, set: () => undefined, clear: () => undefined };

const store = createAppStore({
  extra: { api, cardTokenVault },
  preloadedState: loadPersistedState(window.localStorage),
});
persistStore(store, window.localStorage);
const router = createAppRouter();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('The #root element is missing from index.html.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App store={store} router={router} />
  </StrictMode>,
);
