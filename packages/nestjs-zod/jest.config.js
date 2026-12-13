/* eslint-disable @typescript-eslint/no-require-imports */
const path = require('path');

/**
 * The test suite runs against NestJS 12 by default. Set `NEST_VERSION=11` to
 * run the same suite against NestJS 11 instead.
 *
 * NestJS 11 is installed side by side under `@nestjs/<pkg>-v11` aliases. In
 * NestJS 11 mode every `@nestjs/<pkg>` (and `@nestjs/<pkg>/<subpath>`) import
 * is redirected to the aliased v11 package, including imports made from inside
 * `node_modules` (e.g. `@nestjs/core` importing `@nestjs/common`), so that
 * only a single NestJS major is ever loaded per run.
 */
const NEST_PACKAGES = [
  'common',
  'core',
  'testing',
  'swagger',
  'platform-express',
];

const SUPPORTED_NEST_VERSIONS = ['11', '12'];
const nestVersion = process.env.NEST_VERSION || '12';

if (!SUPPORTED_NEST_VERSIONS.includes(nestVersion)) {
  throw new Error(
    `Unsupported NEST_VERSION "${nestVersion}". Expected one of: ${SUPPORTED_NEST_VERSIONS.join(', ')}`,
  );
}

// NestJS 12 is ESM-only. Jest can only `require()` ES modules from the
// (CommonJS) test files on Node >= 24.9 with `--experimental-vm-modules`
// (set by the `test` script in package.json).
if (nestVersion === '12') {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 24 || (major === 24 && minor < 9)) {
    throw new Error(
      `Running the tests against NestJS 12 requires Node.js >= 24.9 (found ${process.versions.node}), ` +
        'because NestJS 12 is ESM-only and Jest only supports require(esm) from that version on. ' +
        'Use a newer Node.js version or run the suite against NestJS 11 with NEST_VERSION=11.',
    );
  }
}

const moduleNameMapper = {};

if (nestVersion === '11') {
  for (const pkg of NEST_PACKAGES) {
    const pkgDir = path.dirname(
      require.resolve(`@nestjs/${pkg}-v11/package.json`),
    );
    moduleNameMapper[`^@nestjs/${pkg}(/.*)?$`] = `${pkgDir}$1`;
  }
}

/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  passWithNoTests: true,
  moduleNameMapper,
};
