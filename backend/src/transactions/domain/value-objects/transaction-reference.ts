import type { Clock } from '../../../shared/domain/ports/clock';
import type { IdGenerator } from '../../../shared/domain/ports/id-generator';

const RANDOM_PART_LENGTH = 12;

/** Our transaction number, also sent to the gateway: `TX-<yyyyMMdd>-<12 random base32 chars>` (24 chars). */
export const TransactionReference = {
  generate(ids: IdGenerator, clock: Clock): string {
    const day = clock.now().toISOString().slice(0, 10).replaceAll('-', '');
    return `TX-${day}-${ids.randomBase32(RANDOM_PART_LENGTH)}`;
  },
};
