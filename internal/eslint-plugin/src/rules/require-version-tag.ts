import type { Rule } from 'eslint';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { dirname, join, relative, resolve, sep } from 'path';
import { findPackageRoot } from '../find-package-root.ts';
import { parseBlocks } from '../parse-blocks.ts';
import { parseTests } from '../parse-tests.ts';

interface Options {
  /**
   * The versions that can be used in a tag, and the package that each version's
   * tests are copied to. Paths are relative to the closest `package.json`.
   */
  versions: Record<string, string>;
}

/**
 * Requires every test to have a tag like `// sync-tests:copy-to 3, 4.0.0`, and checks that
 * the test is copied to a file in the package of each version in the tag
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
  packagePath: string,
): string | undefined {
  const packageRoot = findPackageRoot(filename);
  const targetPackage = resolve(packageRoot, packagePath);

  if (!existsSync(targetPackage)) {
    return `Tagged for ${version}, but ${packagePath} does not exist`;
  }
  if (findSourceFiles(targetPackage).some(hasBlock)) return undefined;

  // Assumes that the copy will be in the same folder as this file
  const copyDirectory = resolve(
    targetPackage,
    relative(packageRoot, dirname(filename)),
  );
  const path = relative(copyDirectory, filename).split(sep).join('/');
  const from = path.startsWith('.') ? path : `./${path}`;
  return `Tagged for ${version}, but no file in ${packagePath} copies the tests. Add the lines \`// sync-tests:start from=${from} version=${version}\` and \`// sync-tests:end\` to a file there, then run \`pnpm -w sync-tests\``;

  function hasBlock(path: string) {
    return parseBlocks(readFileSync(path, 'utf8')).blocks.some(
      (block) =>
        block.version === version &&
        resolve(dirname(path), block.from) === filename,
    );
  }
}

function findSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' ? [] : findSourceFiles(path);
    }
    return /\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}
