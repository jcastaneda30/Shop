import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { loadPersistedState, persistStore, recoverFromRefresh } from './app/persistence/persistedState';
import { createAppRouter } from './app/router';
import { createAppStore } from './app/store';
import { createCardTokenVault } from './features/checkout/cardTokenVault';
import { createApiClient } from './services/apiClient';
import { encryptWithPublicKey } from './services/jweEncrypt';
import { createPaymentGatewayClient } from './services/paymentGatewayClient';

const api = createApiClient(import.meta.env.VITE_API_URL ?? 'http://localhost:3000', (input, init) =>
  fetch(input, init),
);

const paymentGateway = createPaymentGatewayClient(
  import.meta.env.VITE_PAYMENT_GATEWAY_URL ?? 'https://sandbox.payment-gateway.example/v1',
  (input, init) => fetch(input, init),
  encryptWithPublicKey,
);
const cardTokenVault = createCardTokenVault();

const store = createAppStore({
  extra: { api, cardTokenVault, paymentGateway },
  preloadedState: recoverFromRefresh(loadPersistedState(window.localStorage)),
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
