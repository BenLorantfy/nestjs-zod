import type { Rule } from 'eslint';
import { existsSync, readFileSync } from 'fs';
import { basename, dirname, relative, resolve } from 'path';
import { findPackageRoot } from '../find-package-root';
import { parseBlocks } from '../parse-blocks';
import { parseTests } from '../parse-tests';

interface Options {
  /**
   * The versions that can be used in a tag, and the file that each version's
   * tests are copied to. Paths are relative to the closest `package.json`, and
   * `{name}` is replaced by the name of the file without `.test.ts`.
   */
  versions: Record<string, string>;
}

/**
 * Requires every test to have a tag like `// sync-tests:copy-to 3, 4.0.0`, and checks that
 * each version in the tag has a file that the test is copied to
 */
export const requireVersionTag: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [
      {
        type: 'object',
        properties: {
          versions: {
            type: 'object',
            additionalProperties: { type: 'string' },
          },
        },
        required: ['versions'],
        additionalProperties: false,
      },
    ],
    docs: {
      description: 'Require tests to say which versions of zod they run on',
    },
  },
  create(context) {
    const { sourceCode, filename } = context;
    const { versions } = context.options[0] as Options;

    function report(message: string, start: number, end: number) {
      context.report({
        message,
        loc: {
          start: sourceCode.getLocFromIndex(start),
          end: sourceCode.getLocFromIndex(end),
        },
      });
    }

    return {
      Program() {
        const { tags, problems } = parseTests(sourceCode.text);

        for (const { message, start, end } of problems) {
          report(message, start, end);
        }

        const missingCopies = new Map(
          Object.entries(versions).map(([version, path]) => [
            version,
            getMissingCopyMessage(filename, version, path),
          ]),
        );

        for (const { versions: taggedVersions, start, end } of tags) {
          for (const version of taggedVersions.filter(Boolean)) {
            const message = missingCopies.has(version)
              ? missingCopies.get(version)
              : `Unknown version \`${version}\`. Expected \`none\` or one of: ${Object.keys(versions).join(', ')}`;
            if (message) report(message, start, end);
          }
        }
      },
    };
  },
};

function getMissingCopyMessage(
  filename: string,
  version: string,
  pathTemplate: string,
): string | undefined {
  const packageRoot = findPackageRoot(filename);
  const name = basename(filename).replace(/(\.test)?\.[cm]?[jt]sx?$/, '');
  const copyPath = resolve(packageRoot, pathTemplate.replace('{name}', name));
  const displayPath = relative(packageRoot, copyPath);

  if (!existsSync(copyPath)) {
    return `Tagged for ${version}, but ${displayPath} does not exist`;
  }

  const { blocks } = parseBlocks(readFileSync(copyPath, 'utf8'));
  const hasBlock = blocks.some(
    (block) =>
      block.version === version &&
      resolve(dirname(copyPath), block.from) === filename,
  );
  return hasBlock
    ? undefined
    : `Tagged for ${version}, but ${displayPath} has no sync-tests block that copies from this file`;
}
