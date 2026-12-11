/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: '<rootDir>/test/jsdom-environment.cjs',
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/src/setupTests.ts'],
  transform: {
    '^.+\\.([tj]sx?|mjs)$': 'babel-jest',
  },
  // Some dependencies ship as ES modules only: shadcn's cn, lucide, and react-router
  // with its @remix-run and cookie-es dependencies, and jose.
  transformIgnorePatterns: ['/node_modules/(?!(cn|lucide-react|react-router|@remix-run|cookie-es|jose)/)'],
  moduleNameMapper: {
    '\\.(css|less|scss)$': 'identity-obj-proxy',
    '\\.(png|jpe?g|gif|webp|avif|svg)$': '<rootDir>/test/file-stub.cjs',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/main.tsx',
    '!src/**/*.d.ts',
    '!src/setupTests.ts',
    '!src/test/**',
  ],
  coverageReporters: ['text', 'text-summary', 'lcov'],
  coverageThreshold: {
    global: { lines: 80, branches: 80, functions: 80, statements: 80 },
  },
};
