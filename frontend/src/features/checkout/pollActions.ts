import { createAction } from '@reduxjs/toolkit';

// Lives apart from the slice so the thunks can dispatch it without a circular import.
export const pollAttempted = createAction('checkout/pollAttempted');
