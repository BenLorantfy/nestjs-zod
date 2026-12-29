import { RuleTester } from 'eslint';
import { join } from 'path';
import { syncTests } from './sync-tests.ts';

const filename = join(__dirname, '../../fixtures/v3/src/copy.test.ts');
const FROM = '../../latest/src/books.test.ts';

const explain = (source: string) =>
  `// These tests are copied from \`${source}\`. Edit them there, then run \`pnpm -w sync-tests\``;
const EXPLAIN_FILE =
  '// This file is copied from `latest`. Edit it there, then run `pnpm -w sync-tests`';

const block = (
  options: string,
  content: string,
  explanation = explain('latest'),
) =>
  `const own = 1;\n\n${explanation && `${explanation}\n`}// sync-tests:start ${options}\n${content}// sync-tests:end\n`;

const ZOD_3 = `test('everywhere', () => {
  z.string();
});

describe('group', () => {
  const shared = 1;

  // Explains the test
  test.each([true, false])('zod 3 in group %s', () => {
    expect(shared).toBe(1);
  });
});
`;

const ZOD_4_0_0 = `test('everywhere', () => {
  z.string();
});
`;

const outOfDate = (from: string) =>
  `This block is out of date with ${from}. Make changes there, then run \`pnpm -w sync-tests\` to update the copy.`;

const missingExplanation = (explanation: string) =>
  `Expected this comment directly above the block: \`${explanation}\``;

new RuleTester().run('sync-tests', syncTests, {
  valid: [
    {
      name: 'tag above a test',
      filename,
      code: "// sync-tests:expected-versions latest, 3\ntest('a', () => {});",
    },
    { name: 'no blocks', filename, code: 'const own = 1;' },
    {
      name: 'up to date',
      filename,
      code: block(`from=${FROM} version=3`, ZOD_3),
    },
    {
      name: 'windows line endings',
      filename,
      code: block(`from=${FROM} version=3`, ZOD_3).replace(/\n/g, '\r\n'),
    },
    {
      name: 'no tests for the version',
      filename,
      code: block(`from=${FROM} version=mini`, ''),
    },
    {
      name: 'whole file',
      filename,
      code: block(
        'from=../../latest/src/helpers.ts',
        'export const helper = 1;\n',
        EXPLAIN_FILE,
      ),
    },
  ],
  invalid: [
    {
      name: 'copies everything inside a describe with a tag',
      filename,
      code: block(
        'from=../../latest/src/tagged-describe.test.ts version=3',
        '',
      ),
      output: block(
        'from=../../latest/src/tagged-describe.test.ts version=3',
        `// Explains the group
describe('group', () => {
  const shared = 1;

  test('first', () => {
    expect(shared).toBe(1);
  });

  describe('nested', () => {
    test('second', () => {});
  });
});
`,
      ),
      errors: [
        { message: outOfDate('../../latest/src/tagged-describe.test.ts') },
      ],
    },
    {
      name: 'leaves out markers, tags and explanations when copying a whole file',
      filename,
      code: block('from=../../latest/src/with-block.test.ts', '', EXPLAIN_FILE),
      output: block(
        'from=../../latest/src/with-block.test.ts',
        "test('above the block', () => {});\n\ntest('copied', () => {});\n\n// Below the block\ntest('below the block', () => {});\n",
        EXPLAIN_FILE,
      ),
      errors: [{ message: outOfDate('../../latest/src/with-block.test.ts') }],
    },
    {
      name: 'leaves out generated blocks in the source',
      filename,
      code: block('from=../../latest/src/with-block.test.ts version=3', ''),
      output: block(
        'from=../../latest/src/with-block.test.ts version=3',
        "test('above the block', () => {});\n\n// Below the block\ntest('below the block', () => {});\n",
      ),
      errors: [{ message: outOfDate('../../latest/src/with-block.test.ts') }],
    },
    {
      name: 'missing explanation',
      filename,
      code: block(`from=${FROM} version=3`, ZOD_3, ''),
      output: block(`from=${FROM} version=3`, ZOD_3),
      errors: [{ message: missingExplanation(explain('latest')), line: 3 }],
    },
    {
      name: 'missing explanation on the first line of the file',
      filename,
      code: `// sync-tests:start from=${FROM} version=mini\n// sync-tests:end\n`,
      output: `${explain('latest')}\n// sync-tests:start from=${FROM} version=mini\n// sync-tests:end\n`,
      errors: [{ message: missingExplanation(explain('latest')) }],
    },
    {
      name: 'explanation with the wrong source',
      filename,
      code: block(`from=${FROM} version=3`, ZOD_3, explain('other')),
      output: block(`from=${FROM} version=3`, ZOD_3),
      errors: [{ message: missingExplanation(explain('latest')) }],
    },
    {
      name: 'keeps an unrelated comment above the block',
      filename,
      code: block(`from=${FROM} version=3`, ZOD_3, '// Unrelated'),
      output: block(
        `from=${FROM} version=3`,
        ZOD_3,
        `// Unrelated\n${explain('latest')}`,
      ),
      errors: [{ message: missingExplanation(explain('latest')) }],
    },
    {
      name: 'missing explanation and out of date',
      filename,
      code: block(`from=${FROM} version=3`, '', ''),
      output: block(`from=${FROM} version=3`, ZOD_3),
      errors: [
        { message: missingExplanation(explain('latest')) },
        { message: outOfDate(FROM) },
      ],
    },
    {
      name: 'fills an empty block',
      filename,
      code: block(`from=${FROM} version=3`, ''),
      output: block(`from=${FROM} version=3`, ZOD_3),
      errors: [{ message: outOfDate(FROM), line: 4 }],
    },
    {
      name: 'only copies tests tagged with the version',
      filename,
      code: block(`from=${FROM} version=4.0.0`, ZOD_3),
      output: block(`from=${FROM} version=4.0.0`, ZOD_4_0_0),
      errors: [{ message: outOfDate(FROM) }],
    },
    {
      name: 'reverts edits made in the copy',
      filename,
      code: block(
        `from=${FROM} version=4.0.0`,
        ZOD_4_0_0.replace('string', 'number'),
      ),
      output: block(`from=${FROM} version=4.0.0`, ZOD_4_0_0),
      errors: [{ message: outOfDate(FROM) }],
    },
    {
      name: 'updates a whole file',
      filename,
      code: block('from=../../latest/src/helpers.ts', 'old();\n', EXPLAIN_FILE),
      output: block(
        'from=../../latest/src/helpers.ts',
        'export const helper = 1;\n',
        EXPLAIN_FILE,
      ),
      errors: [{ message: outOfDate('../../latest/src/helpers.ts') }],
    },
    {
      name: 'missing source',
      filename,
      code: block('from=./nope.test.ts version=3', '', explain('nope.test.ts')),
      errors: [{ message: 'Can not find ./nope.test.ts' }],
    },
    {
      name: 'source with an untagged test',
      filename,
      code: block('from=../../latest/src/untagged.test.ts version=3', ''),
      errors: [
        {
          message:
            /^Can not copy tests from \.\.\/\.\.\/latest\/src\/untagged\.test\.ts:1\. Test 'no tag' needs a tag/,
        },
      ],
    },
    {
      name: 'unknown marker',
      filename,
      code: '// sync-tests:copy 3\n',
      errors: [{ message: 'Unknown sync-tests marker' }],
    },
    {
      name: 'missing end marker',
      filename,
      code: `// sync-tests:start from=${FROM} version=3\n`,
      errors: [{ message: 'There is no matching `// sync-tests:end` marker' }],
    },
    {
      name: 'missing start marker',
      filename,
      code: '// sync-tests:end\n',
      errors: [
        { message: 'There is no matching `// sync-tests:start` marker' },
      ],
    },
    {
      name: 'marker without a source',
      filename,
      code: '// sync-tests:start version=3\n',
      errors: [{ message: /^Expected `\/\/ sync-tests:start from=<path>`/ }],
    },
  ],
});
