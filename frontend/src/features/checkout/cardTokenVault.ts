// The card token lives only here, in memory: never in Redux, storage or React state.
export type CardTokenVault = {
  get(): string | null;
  set(token: string): void;
  clear(): void;
};

// The token sits in a closure: not in Redux, storage or React state, so a refresh empties it.
export function createCardTokenVault(): CardTokenVault {
  let token: string | null = null;
  return {
    get: () => token,
    set: (value) => {
      token = value;
    },
    clear: () => {
      token = null;
    },
  };
}
