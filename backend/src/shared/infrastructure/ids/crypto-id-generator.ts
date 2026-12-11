import { randomInt, randomUUID } from 'node:crypto';
import type { IdGenerator } from '../../domain/ports/id-generator';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export class CryptoIdGenerator implements IdGenerator {
  uuid(): string {
    return randomUUID();
  }

  randomBase32(length: number): string {
    return Array.from(
      { length },
      () => BASE32_ALPHABET[randomInt(BASE32_ALPHABET.length)],
    ).join('');
  }
}
