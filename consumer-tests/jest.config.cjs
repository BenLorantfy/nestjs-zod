/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  rootDir: 'src',
  transform: { '^.+\\.ts$': 'ts-jest' },
  // Allow `./app.js` imports (required by nodenext in ESM) to resolve to `.ts`
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
};
