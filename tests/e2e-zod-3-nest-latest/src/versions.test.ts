import { readFileSync, realpathSync } from 'fs';
import { createRequire } from 'module';

const requireFromTests = createRequire(import.meta.filename);
const requireFromNestjsZod = createRequire(
  realpathSync(requireFromTests.resolve('nestjs-zod')),
);

function getPackageJson(require: NodeJS.Require, name: string) {
  return realpathSync(require.resolve(`${name}/package.json`));
}

// If `nestjs-zod` is symlinked instead of injected, it loads its own versions of
// these packages, and every other test in this package would be testing the wrong
// versions
test.each([
  ['zod', '3.25.76'],
  ['@nestjs/common', '12.'],
  ['@nestjs/swagger', '12.'],
])(
  'nestjs-zod and the tests load the same %s, with version %s',
  (name, expectedVersion) => {
    const usedByTests = getPackageJson(requireFromTests, name);
    const usedByNestjsZod = getPackageJson(requireFromNestjsZod, name);
    const { version } = JSON.parse(readFileSync(usedByTests, 'utf8'));

    expect(usedByNestjsZod).toBe(usedByTests);
    expect(version.slice(0, expectedVersion.length)).toBe(expectedVersion);
  },
);
