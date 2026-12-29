import type { Rule } from 'eslint';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { dirname, join, relative, resolve, sep } from 'path';
import { findPackageRoot } from '../find-package-root.ts';
import { parseBlocks } from '../parse-blocks.ts';
import { parseTests } from '../parse-tests.ts';

interface Options {
  /**
   * The zod version of the file being linted. Every tag must include this
   * version, and it does not need a copy.
   */
  source: string;
  /**
   * The other versions that can be used in a tag, and the package that each
   * version's tests are copied to. Paths are relative to the closest
   * `package.json`.
   */
  versions: Record<string, string>;
}

/**
 * Requires every test to have a tag like
 * `// sync-tests:expected-versions latest, 3, 4.0.0`, and checks that the test
 * is copied to a file in the package of each other version in the tag
 */
export const requireVersionTag: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [
      {
        type: 'object',
        properties: {
          source: { type: 'string' },
          versions: {
            type: 'object',
            additionalProperties: { type: 'string' },
          },
        },
        required: ['source', 'versions'],
        additionalProperties: false,
      },
    ],
    docs: {
      description: 'Require tests to say which versions of zod they run on',
    },
  },
  create(context) {
    const { sourceCode, filename } = context;
    const { source, versions } = context.options[0] as Options;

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

        const knownVersions = [...new Set([source, ...Object.keys(versions)])];
        const missingCopies = new Map(
          Object.entries(versions).map(([version, path]) => [
            version,
            getMissingCopyMessage(filename, version, path),
          ]),
        );

        for (const { versions: taggedVersions, start, end } of tags) {
          if (
            taggedVersions.every(Boolean) &&
            !taggedVersions.includes(source)
          ) {
            report(
              `Include \`${source}\` in the expected versions`,
              start,
              end,
            );
          }

          for (const version of taggedVersions.filter(Boolean)) {
            if (version === source) continue;

            const message = missingCopies.has(version)
              ? missingCopies.get(version)
              : `Unknown version \`${version}\`. Expected one of: ${knownVersions.join(', ')}`;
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
