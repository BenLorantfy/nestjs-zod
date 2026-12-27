import { RuleTester } from 'eslint';
import { join } from 'path';
import { requireVersionTag } from './require-version-tag';

const filename = join(__dirname, '../../fixtures/latest/src/books.test.ts');
const options = [
  {
    versions: {
      '3': '../v3/src/{name}.test.ts',
      '4.0.0': '../v4/src/{name}.test.ts',
      mini: './src/{name}.mini.test.ts',
    },
  },
];

new RuleTester().run('require-version-tag', requireVersionTag, {
  valid: [
    {
      name: 'untagged test inside a generated block',
      filename,
      options,
      code: "// sync-tests:start from=./a.test.ts version=3\ntest('a', () => {});\n// sync-tests:end\n",
    },
    {
      name: 'version with a copy',
      filename,
      options,
      code: "// sync-tests:copy-to 3\ntest('a', () => {});",
    },
    {
      name: 'none',
      filename,
      options,
      code: "// sync-tests:copy-to none\ntest('a', () => {});",
    },
    {
      name: 'inside a describe, below another comment',
      filename,
      options,
      code: "describe('a', () => {\n  // Why\n  // sync-tests:copy-to 3\n  it.each([1])('b', () => {});\n});",
    },
    {
      name: 'code that is not a test',
      filename,
      options,
      code: 'beforeEach(() => {});',
    },
  ],
  invalid: [
    {
      name: 'missing tag',
      filename,
      options,
      code: "test('a', () => {});",
      errors: [{ message: /^Test 'a' needs a tag directly above it/ }],
    },
    {
      name: 'missing tag on test.each inside a describe',
      filename,
      options,
      code: "describe('a', () => {\n  test.each([1])('b', () => {});\n});",
      errors: [{ message: /^Test 'b' needs a tag/, line: 2 }],
    },
    {
      name: 'blank line between the tag and the test',
      filename,
      options,
      code: "// sync-tests:copy-to 3\n\ntest('a', () => {});",
      errors: [
        { message: 'This tag is not directly above a test', line: 1 },
        { message: /^Test 'a' needs a tag/, line: 3 },
      ],
    },
    {
      name: 'test that can not be copied',
      filename,
      options,
      code: "for (const a of [1]) {\n  test('a', () => {});\n}",
      errors: [{ message: /^Tests must be at the top level/, line: 2 }],
    },
    {
      name: 'unknown version',
      filename,
      options,
      code: "// sync-tests:copy-to 5\ntest('a', () => {});",
      errors: [
        {
          message:
            'Unknown version `5`. Expected `none` or one of: 3, 4.0.0, mini',
        },
      ],
    },
    {
      name: 'empty version',
      filename,
      options,
      code: "// sync-tests:copy-to 3,\ntest('a', () => {});",
      errors: [
        {
          message:
            'List the versions separated by commas, or use `// sync-tests:copy-to none`',
        },
      ],
    },
    {
      name: 'no versions',
      filename,
      options,
      code: "// sync-tests:copy-to\ntest('a', () => {});",
      errors: [{ message: /^List the versions separated by commas/ }],
    },
    {
      name: 'none combined with a version',
      filename,
      options,
      code: "// sync-tests:copy-to none, 3\ntest('a', () => {});",
      errors: [{ message: '`none` can not be combined with other versions' }],
    },
    {
      name: 'copy file does not exist',
      filename,
      options,
      code: "// sync-tests:copy-to mini\ntest('a', () => {});",
      errors: [
        {
          message: 'Tagged for mini, but src/books.mini.test.ts does not exist',
        },
      ],
    },
    {
      name: 'copy file has no block for this file',
      filename,
      options,
      code: "// sync-tests:copy-to 4.0.0\ntest('a', () => {});",
      errors: [
        {
          message:
            'Tagged for 4.0.0, but ../v4/src/books.test.ts has no sync-tests block that copies from this file',
        },
      ],
    },
  ],
});
