// Used only by Jest. TypeScript 7 ships no JS compiler API (ts-jest/ts-node need it),
// so tests are transpiled by Babel and `cdk` runs the app through tsx; `tsc` only type-checks.
module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { node: 'current' } }],
    '@babel/preset-typescript',
  ],
};
