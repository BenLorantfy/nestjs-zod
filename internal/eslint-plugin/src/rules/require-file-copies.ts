import type { Rule } from 'eslint';
import { existsSync, readFileSync } from 'fs';
import { basename, dirname, relative, resolve, sep } from 'path';
import { findPackageRoot } from '../find-package-root.ts';
import { parseBlocks } from '../parse-blocks.ts';

interface Options {
  /**
   * The files that each file should be copied to. Paths are relative to the
   * closest `package.json`, and `{file}` is replaced by the name of the file.
   */
  copies: string[];
}

/**
 * Requires a file to have whole-file copies in other packages. Whether those
 * copies are up to date is checked by `sync-tests`, in the other packages.
 */
export const requireFileCopies: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [
      {
        type: 'object',
        properties: {
          copies: { type: 'array', items: { type: 'string' } },
        },
        required: ['copies'],
        additionalProperties: false,
      },
    ],
    docs: {
      description: 'Require a file to be copied to other packages',
    },
  },
  create(context) {
    const { filename } = context;
    const { copies } = context.options[0] as Options;

    return {
      Program() {
        const packageRoot = findPackageRoot(filename);

        for (const pathTemplate of copies) {
          const copyPath = resolve(
            packageRoot,
            pathTemplate.replace('{file}', basename(filename)),
          );
          if (hasCopy(copyPath, filename)) continue;

          const displayPath = toPosix(relative(packageRoot, copyPath));
          const from = toPosix(relative(dirname(copyPath), filename));
          context.report({
            message: `Expected ${displayPath} to be a copy of this file. Create it with the lines \`// sync-tests:start from=${from}\` and \`// sync-tests:end\`, then run \`pnpm -w sync-tests\`.`,
            loc: { line: 1, column: 0 },
          });
        }
      },
    };
  },
};

function hasCopy(copyPath: string, filename: string) {
  if (!existsSync(copyPath)) return false;
  const { blocks } = parseBlocks(readFileSync(copyPath, 'utf8'));
  return blocks.some(
    ({ from, version }) =>
      version === undefined && resolve(dirname(copyPath), from) === filename,
  );
}

function toPosix(path: string) {
  return path.split(sep).join('/');
}
