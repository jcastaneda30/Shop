/** The gateway did not answer, answered with a server error, or sent something we cannot read. */
export type PaymentGatewayUnavailable = { code: 'PAYMENT_GATEWAY_UNAVAILABLE' };

/** The gateway refused the payment request (invalid token, bad signature, duplicate reference). Internal: the API answers 201 with status ERROR. */
export type PaymentRejected = { code: 'PAYMENT_REJECTED'; reason: string };
