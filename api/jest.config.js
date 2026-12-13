/** @type {import('jest').Config} */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.(spec|e2e-spec)\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }] },
  testEnvironment: 'node',
  // Cada archivo levanta su propio MongoMemoryReplSet; la primera vez descarga el binario de mongod.
  testTimeout: 120000,
  setupFiles: ['<rootDir>/test/setup-env.ts'],
};
