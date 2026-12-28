import { RuleTester } from 'eslint';
import { join } from 'path';
import { requireFileCopies } from './require-file-copies.ts';

const fixture = (name: string) =>
  join(__dirname, '../../fixtures/latest/src', name);
const options = [{ copies: ['../v3/src/{file}'] }];

const missingCopy = (name: string) =>
  `Expected ../v3/src/${name} to be a copy of this file. Create it with the lines \`// sync-tests:start from=../../latest/src/${name}\` and \`// sync-tests:end\`, then run \`pnpm -w sync-tests\`.`;

new RuleTester().run('require-file-copies', requireFileCopies, {
  valid: [
    {
      name: 'file with a copy',
      filename: fixture('helpers.ts'),
      options,
      code: '',
    },
    {
      name: 'no copies required',
      filename: fixture('untagged.test.ts'),
      options: [{ copies: [] }],
      code: '',
    },
  ],
  invalid: [
    {
      name: 'copy does not exist',
      filename: fixture('untagged.test.ts'),
      options,
      code: '',
      errors: [{ message: missingCopy('untagged.test.ts') }],
    },
    {
      name: 'file only has a copy of the tests for one version',
      filename: fixture('with-block.test.ts'),
      options,
      code: '',
      errors: [{ message: missingCopy('with-block.test.ts') }],
    },
    {
      name: 'reports each missing copy',
      filename: fixture('helpers.ts'),
      options: [
        { copies: ['../v3/src/{file}', '../v4/src/{file}', '../v5/{file}'] },
      ],
      code: '',
      errors: [
        { message: /^Expected \.\.\/v4\/src\/helpers\.ts to be a copy/ },
        { message: /^Expected \.\.\/v5\/helpers\.ts to be a copy/ },
      ],
    },
  ],
});
