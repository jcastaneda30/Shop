import { createCardTokenVault } from './cardTokenVault';

describe('card token vault', () => {
  it('returns the token after set', () => {
    const vault = createCardTokenVault();
    vault.set('tok_1');
    expect(vault.get()).toBe('tok_1');
  });

  it('returns null after clear', () => {
    const vault = createCardTokenVault();
    vault.set('tok_1');
    vault.clear();
    expect(vault.get()).toBeNull();
  });

  it('starts empty, like a page after a refresh', () => {
    expect(createCardTokenVault().get()).toBeNull();
  });

  it('does not share the token between instances', () => {
    const first = createCardTokenVault();
    first.set('tok_1');
    expect(createCardTokenVault().get()).toBeNull();
  });
});
