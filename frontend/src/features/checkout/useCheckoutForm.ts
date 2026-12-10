import { useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { validateCard, type CardErrors, type CardFields } from '@/lib/cardValidation';
import {
  validateCustomer,
  validateShippingAddress,
  type CustomerDraft,
  type FieldErrors,
  type ShippingAddressDraft,
} from '@/lib/formValidation';
import {
  emptyCustomer,
  emptyShippingAddress,
  goToStep,
  saveCustomer,
  saveShippingAddress,
} from './checkoutSlice';
import { registerCustomer, tokenizeCard } from './checkoutThunks';
import { CARD_FIELD_IDS, CUSTOMER_FIELD_IDS, SHIPPING_FIELD_IDS } from './fieldIds';

type ShippingField = Exclude<keyof ShippingAddressDraft, 'country'>;

const emptyCard: CardFields = { number: '', expiry: '', cvc: '', holder: '' };
const INVALID_VALUE_MESSAGE = 'Check this value';
const TOKENIZATION_ERROR_MESSAGE = 'We could not verify your card. Check the data or try another card.';
export const SUBMIT_ERROR_MESSAGE = 'We could not save your details. Please try again.';

function without<Fields>(errors: FieldErrors<Fields>, field: keyof Fields): FieldErrors<Fields> {
  const { [field]: _removed, ...rest } = errors;
  return rest as FieldErrors<Fields>;
}

// Field ids are declared in form order, so the first one is the first invalid field.
function idsWithErrors(ids: Record<string, string>, errors: Record<string, string | undefined>): string[] {
  return Object.entries(ids)
    .filter(([field]) => errors[field] !== undefined)
    .map(([, id]) => id);
}

function serverFieldNames(details: Record<string, unknown> | undefined): string[] {
  const fields = details?.fields;
  return Array.isArray(fields) ? fields.filter((field): field is string => typeof field === 'string') : [];
}

export function useCheckoutForm() {
  const dispatch = useAppDispatch();
  const customer = useAppSelector((state) => state.checkout.customer) ?? emptyCustomer;
  const shipping = useAppSelector((state) => state.checkout.shippingAddress) ?? emptyShippingAddress;
  const isSubmitting = useAppSelector(
    (state) =>
      state.checkout.registration.status === 'loading' ||
      state.checkout.tokenization.status === 'loading' ||
      // A failed config load does not block: submitting retries it.
      state.checkout.config.status === 'loading',
  );
  const cardReentryRequired = useAppSelector((state) => state.checkout.cardReentryRequired);
  // Covers the gap between registration and tokenization, where no slice status is "loading" yet.
  const inFlight = useRef(false);
  // Card values stay in local state: never in Redux, storage or a request to our API.
  const [card, setCard] = useState<CardFields>(emptyCard);
  const [customerErrors, setCustomerErrors] = useState<FieldErrors<CustomerDraft>>({});
  const [shippingErrors, setShippingErrors] = useState<FieldErrors<ShippingAddressDraft>>({});
  const [cardErrors, setCardErrors] = useState<CardErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const changeCustomer = (field: keyof CustomerDraft, value: string) => {
    setCustomerErrors((errors) => without(errors, field));
    dispatch(saveCustomer({ [field]: value }));
  };
  const changeShipping = (field: ShippingField, value: string) => {
    setShippingErrors((errors) => without(errors, field));
    dispatch(saveShippingAddress({ [field]: value }));
  };
  const changeCard = (field: keyof CardFields, value: string) => {
    setCardErrors((errors) => without(errors, field));
    setCard((current) => ({ ...current, [field]: value }));
  };

  const blurCustomer = (field: keyof CustomerDraft) => {
    const message = validateCustomer(customer)[field];
    if (message) setCustomerErrors((errors) => ({ ...errors, [field]: message }));
  };
  const blurShipping = (field: ShippingField) => {
    const message = validateShippingAddress(shipping)[field];
    if (message) setShippingErrors((errors) => ({ ...errors, [field]: message }));
  };
  const blurCard = (field: keyof CardFields) => {
    const message = validateCard(card, new Date())[field];
    if (message) setCardErrors((errors) => ({ ...errors, [field]: message }));
  };

  const copyFromCustomer = () => {
    setShippingErrors((errors) => without(without(errors, 'recipientName'), 'recipientPhone'));
    dispatch(saveShippingAddress({ recipientName: customer.fullName, recipientPhone: customer.phone }));
  };

  const submit = async () => {
    setSubmitError(null);
    const nextCustomerErrors = validateCustomer(customer);
    const nextShippingErrors = validateShippingAddress(shipping);
    const nextCardErrors = validateCard(card, new Date());
    setCustomerErrors(nextCustomerErrors);
    setShippingErrors(nextShippingErrors);
    setCardErrors(nextCardErrors);
    const orderedIds = [
      ...idsWithErrors(CUSTOMER_FIELD_IDS, nextCustomerErrors),
      ...idsWithErrors(SHIPPING_FIELD_IDS, nextShippingErrors),
      ...idsWithErrors(CARD_FIELD_IDS, nextCardErrors),
    ];
    if (orderedIds.length > 0) {
      document.getElementById(orderedIds[0])?.focus();
      return;
    }

    if (inFlight.current || isSubmitting) return;
    inFlight.current = true;
    try {
      await registerAndTokenize();
    } finally {
      inFlight.current = false;
    }
  };

  const registerAndTokenize = async () => {
    const result = await dispatch(registerCustomer());
    if (registerCustomer.fulfilled.match(result)) {
      try {
        const tokenization = await dispatch(tokenizeCard(card));
        // A skipped duplicate has no payload to report: the first call is still running.
        if (tokenizeCard.rejected.match(tokenization) && !tokenization.meta.condition) {
          setSubmitError(TOKENIZATION_ERROR_MESSAGE);
        }
      } finally {
        // Card fields are cleared as soon as tokenization ends, whether it succeeded or failed.
        setCard(emptyCard);
      }
      return;
    }
    // A skipped duplicate submit has no payload: the first request is still running.
    if (!registerCustomer.rejected.match(result) || result.meta.condition) return;
    const { code, details } = result.payload ?? { code: 'UNKNOWN_ERROR', details: undefined };
    const rejected = serverFieldNames(details).filter((field): field is keyof CustomerDraft => field in CUSTOMER_FIELD_IDS);
    if (code === 'VALIDATION_ERROR' && rejected.length > 0) {
      const rejectedErrors = Object.fromEntries(rejected.map((field) => [field, INVALID_VALUE_MESSAGE]));
      setCustomerErrors(rejectedErrors);
      // The inputs are not yet marked invalid (React has not re-rendered), so focus by id directly.
      const [firstId] = idsWithErrors(CUSTOMER_FIELD_IDS, rejectedErrors);
      document.getElementById(firstId)?.focus();
      return;
    }
    setSubmitError(SUBMIT_ERROR_MESSAGE);
  };

  const close = () => dispatch(goToStep('idle'));

  return {
    customer, shipping, card, customerErrors, shippingErrors, cardErrors, submitError, isSubmitting, cardReentryRequired,
    changeCustomer, changeShipping, changeCard, blurCustomer, blurShipping, blurCard,
    copyFromCustomer, submit, close,
  };
}
