// The card token lives only here, in memory: never in Redux, storage or React state.
export type CardTokenVault = {
  get(): string | null;
  set(token: string): void;
  clear(): void;
};
