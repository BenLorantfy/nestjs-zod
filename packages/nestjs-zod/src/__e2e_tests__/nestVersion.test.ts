/* eslint-disable @typescript-eslint/no-require-imports */

// Guards the NestJS version matrix (see jest.config.js): makes sure the suite
// really runs against the NestJS major selected via `NEST_VERSION`, and that
// no package silently falls back to another major.
const expectedMajor = process.env.NEST_VERSION || '12';

test.each(['common', 'core', 'testing', 'swagger', 'platform-express'])(
  `@nestjs/%s resolves to major version ${expectedMajor}`,
  (pkg) => {
    const { version } = require(`@nestjs/${pkg}/package.json`);
    expect(version.split('.')[0]).toBe(expectedMajor);
  },
);
