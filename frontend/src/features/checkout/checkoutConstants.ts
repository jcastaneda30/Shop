// Polling of GET /transactions/:id after the payment was sent: 20 attempts, 3 s apart (about a minute).
export const POLL_INTERVAL_MS = 3000;
export const POLL_MAX_ATTEMPTS = 20;
