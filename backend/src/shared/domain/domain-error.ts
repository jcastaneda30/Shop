/** Base shape of every expected failure: a discriminated union on `code`. */
export type DomainError = { readonly code: string };
