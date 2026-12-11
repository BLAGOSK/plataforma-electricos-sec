/** Pruebas e2e contra PostgreSQL real (DATABASE_URL de apps/api/.env). Uso: npm run test:e2e */
module.exports = {
  rootDir: '.',
  testRegex: '.*\\.e2e-spec\\.ts$',
  moduleFileExtensions: ['js', 'json', 'ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }] },
  moduleNameMapper: { '^@electricos/shared$': '<rootDir>/../../../packages/shared/src/index.ts' },
  testEnvironment: 'node',
  testTimeout: 30000,
};
