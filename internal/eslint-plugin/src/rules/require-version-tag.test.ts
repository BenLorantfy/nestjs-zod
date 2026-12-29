import { RuleTester } from 'eslint';
import { join } from 'path';
import { requireVersionTag } from './require-version-tag.ts';

const filename = join(__dirname, '../../fixtures/latest/src/books.test.ts');
const options = [
  {
    versions: {
      '3': '../v3',
      '4.0.0': '../v4',
      mini: '.',
      missing: '../missing',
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
      name: 'version with a copy in a file with another name, in the same package',
      filename,
      options,
      code: "// sync-tests:copy-to mini\ntest('a', () => {});",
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
      name: 'tag on a describe applies to all tests inside it',
      filename,
      options,
      code: "// sync-tests:copy-to 3\ndescribe('a', () => {\n  test('b', () => {});\n\n  describe('c', () => {\n    for (const d of [1]) test('e', () => {});\n  });\n});",
    },
    {
      name: 'tag on a describe inside another describe',
      filename,
      options,
      code: "describe('a', () => {\n  // sync-tests:copy-to 3\n  describe.each([1])('b', () => {\n    test('c', () => {});\n  });\n});",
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
      name: 'tag inside a describe that already has a tag',
      filename,
      options,
      code: "// sync-tests:copy-to 3\ndescribe('a', () => {\n  // sync-tests:copy-to none\n  test('b', () => {});\n});",
      errors: [
        {
          message: /^The `describe` around this tag already has a tag/,
          line: 3,
        },
      ],
    },
    {
      name: 'unknown version on a describe',
      filename,
      options,
      code: "// sync-tests:copy-to 5\ndescribe('a', () => {});",
      errors: [{ message: /^Unknown version `5`/, line: 1 }],
    },
    {
      name: 'test next to a describe with a tag',
      filename,
      options,
      code: "// sync-tests:copy-to 3\ndescribe('a', () => {});\ntest('b', () => {});",
      errors: [{ message: /^Test 'b' needs a tag/, line: 3 }],
    },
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
        {
          message: 'This tag is not directly above a test or `describe`',
          line: 1,
        },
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
            'Unknown version `5`. Expected `none` or one of: 3, 4.0.0, mini, missing',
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
      name: 'package does not exist',
      filename,
      options,
      code: "// sync-tests:copy-to missing\ntest('a', () => {});",
      errors: [
        { message: 'Tagged for missing, but ../missing does not exist' },
      ],
    },
    {
      name: 'no file in the package copies from this file',
      filename,
      options,
      code: "// sync-tests:copy-to 4.0.0\ntest('a', () => {});",
      errors: [
        {
          message:
            'Tagged for 4.0.0, but no file in ../v4 copies the tests. Add the lines `// sync-tests:start from=../../latest/src/books.test.ts version=4.0.0` and `// sync-tests:end` to a file there, then run `pnpm -w sync-tests`',
        },
      ],
    },
    {
      name: 'package only copies the tests of another version',
      filename,
      options: [{ versions: { '4.0.0': '../v3' } }],
      code: "// sync-tests:copy-to 4.0.0\ntest('a', () => {});",
      errors: [{ message: /^Tagged for 4.0.0, but no file in \.\.\/v3/ }],
    },
  ],
});
