import type { AppConfig } from '../../../shared/infrastructure/config/app-config';
import type { FeePolicy } from '../../domain/ports/fee-policy';

/** The fees come from env vars (BASE_FEE_IN_CENTS, DELIVERY_FEE_IN_CENTS). */
export const configFeePolicy = (
  config: Pick<AppConfig, 'fees'>,
): FeePolicy => ({
  baseFeeInCents: config.fees.baseFeeInCents,
  deliveryFeeInCents: config.fees.deliveryFeeInCents,
});
