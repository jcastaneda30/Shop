import type { AcceptanceTokens } from '../../domain/ports/payment-gateway';

// The gateway's JSON shapes live only in this folder.

type RawAcceptance = { acceptance_token: string; permalink: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isRawAcceptance = (value: unknown): value is RawAcceptance =>
  isRecord(value) &&
  typeof value.acceptance_token === 'string' &&
  typeof value.permalink === 'string';

export const PaymentGatewayMapper = {
  /** Reads `data.presigned_acceptance` and `data.presigned_personal_data_auth` of the merchant answer. */
  toAcceptanceTokens(body: unknown): AcceptanceTokens | null {
    if (!isRecord(body) || !isRecord(body.data)) return null;
    const {
      presigned_acceptance: endUser,
      presigned_personal_data_auth: personalData,
    } = body.data;
    if (!isRawAcceptance(endUser) || !isRawAcceptance(personalData))
      return null;
    return {
      endUserPolicy: {
        acceptanceToken: endUser.acceptance_token,
        permalink: endUser.permalink,
      },
      personalDataAuth: {
        acceptanceToken: personalData.acceptance_token,
        permalink: personalData.permalink,
      },
    };
  },
};
