export const ID_GENERATOR = Symbol('IdGenerator');

export interface IdGenerator {
  /** A new UUID v4. */
  uuid(): string;
  /** `length` random characters of the RFC 4648 base32 alphabet (A–Z, 2–7). */
  randomBase32(length: number): string;
}
