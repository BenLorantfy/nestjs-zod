import { readFileSync, realpathSync } from 'fs';
import { createRequire } from 'module';
import { dirname, join } from 'path';

const EXPECTED_ZOD_VERSION = '3.25.76';

function getZodPackageJson(fromFile: string) {
  return realpathSync(createRequire(fromFile).resolve('zod/package.json'));
}

// If `nestjs-zod` is symlinked instead of injected, it loads its own version of
// zod, and every other test in this package would be testing the wrong version
test('nestjs-zod loads the version of zod installed in this package', () => {
  const nestjsZod = realpathSync(
    createRequire(__filename).resolve('nestjs-zod'),
  );
  const zodUsedByTests = getZodPackageJson(__filename);
  const zodUsedByNestjsZod = getZodPackageJson(
    join(dirname(nestjsZod), 'x.js'),
  );

  expect(zodUsedByNestjsZod).toBe(zodUsedByTests);
  expect(JSON.parse(readFileSync(zodUsedByTests, 'utf8')).version).toBe(
    EXPECTED_ZOD_VERSION,
  );
});
