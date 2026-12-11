import {
  initialCheckoutState,
  type CheckoutState,
  type CheckoutStep,
  type CustomerDraft,
  type ShippingAddressDraft,
  type TransactionSnapshot,
} from '@/features/checkout/checkoutSlice';
import {
  isInteger,
  isNullableString,
  isRecord,
  isString,
  isTransactionStatus,
} from '@/services/apiGuards';
import type { RootState } from '../rootReducer';

export const PERSISTED_STATE_KEY = 'shop:v1';
export const PERSISTED_STATE_VERSION = 1;
export const PERSIST_THROTTLE_MS = 500;

// The whitelist. Card fields and the card token are never part of it.
export type PersistedCheckout = Pick<
  CheckoutState,
  | 'step'
  | 'productId'
  | 'quantity'
  | 'customerId'
  | 'customer'
  | 'shippingAddress'
  | 'transaction'
  | 'idempotencyKey'
>;

export type PersistedState = {
  version: typeof PERSISTED_STATE_VERSION;
  checkout: PersistedCheckout;
};

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

const CHECKOUT_STEPS: readonly CheckoutStep[] = ['idle', 'form', 'summary', 'paying', 'result'];

export function selectPersistedState(state: RootState): PersistedState {
  const { checkout } = state;
  return {
    version: PERSISTED_STATE_VERSION,
    checkout: {
      step: checkout.step,
      productId: checkout.productId,
      quantity: checkout.quantity,
      customerId: checkout.customerId,
      customer: checkout.customer,
      shippingAddress: checkout.shippingAddress,
      transaction: checkout.transaction,
      idempotencyKey: checkout.idempotencyKey,
    },
  };
}

function isCheckoutStep(value: unknown): value is CheckoutStep {
  return CHECKOUT_STEPS.some((step) => step === value);
}

function isCustomerDraft(value: unknown): value is CustomerDraft {
  return isRecord(value) && isString(value.fullName) && isString(value.email) && isString(value.phone);
}

function isShippingAddressDraft(value: unknown): value is ShippingAddressDraft {
  return (
    isRecord(value) &&
    ['recipientName', 'recipientPhone', 'addressLine1', 'addressLine2', 'city', 'region', 'postalCode'].every(
      (key) => isString(value[key]),
    ) &&
    value.country === 'CO'
  );
}

function isTransactionSnapshot(value: unknown): value is TransactionSnapshot {
  return isRecord(value) && isString(value.id) && isTransactionStatus(value.status);
}

function isPersistedCheckout(value: unknown): value is PersistedCheckout {
  return (
    isRecord(value) &&
    isCheckoutStep(value.step) &&
    isNullableString(value.productId) &&
    isInteger(value.quantity) &&
    value.quantity >= 1 &&
    isNullableString(value.customerId) &&
    (value.customer === null || isCustomerDraft(value.customer)) &&
    (value.shippingAddress === null || isShippingAddressDraft(value.shippingAddress)) &&
    (value.transaction === null || isTransactionSnapshot(value.transaction)) &&
    isNullableString(value.idempotencyKey)
  );
}

function isPersistedState(value: unknown): value is PersistedState {
  return (
    isRecord(value) && value.version === PERSISTED_STATE_VERSION && isPersistedCheckout(value.checkout)
  );
}

// Anything missing, corrupted or from another version is discarded, so the app starts clean.
export function loadPersistedState(storage: ReadableStorage): Pick<RootState, 'checkout'> | undefined {
  let parsed: unknown;
  try {
    const raw = storage.getItem(PERSISTED_STATE_KEY);
    if (raw === null) {
      return undefined;
    }
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }

  if (!isPersistedState(parsed)) {
    return undefined;
  }

  const { checkout } = parsed;
  return {
    checkout: {
      ...initialCheckoutState,
      step: checkout.step,
      productId: checkout.productId,
      quantity: checkout.quantity,
      customerId: checkout.customerId,
      customer: checkout.customer,
      shippingAddress: checkout.shippingAddress,
      transaction: checkout.transaction,
      idempotencyKey: checkout.idempotencyKey,
    },
  };
}

// The card token lives in memory only, so right after a page load the vault is always empty.
// A step that needs the token goes back to the form, keeping the customer and delivery data.
export function recoverFromRefresh(
  persisted: Pick<RootState, 'checkout'> | undefined,
): Pick<RootState, 'checkout'> | undefined {
  if (!persisted) {
    return undefined;
  }
  const { checkout } = persisted;
  const needsToken = checkout.step === 'summary' || (checkout.step === 'paying' && checkout.transaction === null);
  return needsToken ? { checkout: { ...checkout, step: 'form', cardReentryRequired: true } } : persisted;
}

export function savePersistedState(storage: WritableStorage, state: RootState): void {
  try {
    storage.setItem(PERSISTED_STATE_KEY, JSON.stringify(selectPersistedState(state)));
  } catch {
    // A full or blocked storage only costs the refresh recovery; the app keeps working.
  }
}

type PersistableStore = {
  getState(): RootState;
  subscribe(listener: () => void): () => void;
};

export function persistStore(
  store: PersistableStore,
  storage: WritableStorage,
  throttleMs: number = PERSIST_THROTTLE_MS,
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const unsubscribe = store.subscribe(() => {
    if (timer !== null) {
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      savePersistedState(storage, store.getState());
    }, throttleMs);
  });

  return () => {
    unsubscribe();
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}
