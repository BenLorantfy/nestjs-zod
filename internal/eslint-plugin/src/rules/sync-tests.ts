import type { Rule } from 'eslint';
import { existsSync, readFileSync } from 'fs';
import { basename, dirname, resolve } from 'path';
import { findPackageRoot } from '../find-package-root.ts';
import { type Block, parseBlocks, removeMarkers } from '../parse-blocks.ts';
import { parseTests, renderTests } from '../parse-tests.ts';

/**
 * Fills the blocks between `// sync-tests:start` and `// sync-tests:end` with
 * tests from another file, and reports them if they are out of date. Also
 * requires a comment above each block that explains where to edit the tests.
 */
export const syncTests: Rule.RuleModule = {
  meta: {
    type: 'problem',
    fixable: 'code',
    schema: [],
    docs: {
      description: 'Keep copied tests in sync with the file they come from',
    },
  },
  create(context) {
    const { sourceCode } = context;

    function getLoc(start: number, end: number) {
      return {
        start: sourceCode.getLocFromIndex(start),
        end: sourceCode.getLocFromIndex(end),
      };
    }

    return {
      Program() {
        const { text } = sourceCode;
        const { blocks, problems } = parseBlocks(text);

        for (const { message, start, end } of problems) {
          context.report({ message, loc: getLoc(start, end) });
        }

        for (const block of blocks) {
          const loc = getLoc(block.markerStart, block.markerEnd);

          const explanation = getExplanation(block, context.filename);
          const above = getLineAbove(text, block.markerStart);
          if (above.text !== explanation) {
            context.report({
              message: `Expected this comment directly above the block: \`${explanation}\``,
              loc,
              fix: (fixer) =>
                EXPLANATION.test(above.text)
                  ? fixer.replaceTextRange(
                      [above.start, above.end],
                      explanation,
                    )
                  : fixer.insertTextBeforeRange(
                      [block.markerStart, block.markerEnd],
                      `${explanation}\n`,
                    ),
            });
          }

          const result = getExpectedContent(block, context.filename);

          if ('error' in result) {
            context.report({ message: result.error, loc });
            continue;
          }

          const content = text.slice(block.contentStart, block.contentEnd);
          if (normalizeLineEndings(content) !== result.content) {
            context.report({
              message: `This block is out of date with ${block.from}. Make changes there, then run \`pnpm -w sync-tests\` to update the copy.`,
              loc,
              fix: (fixer) =>
                fixer.replaceTextRange(
                  [block.contentStart, block.contentEnd],
                  result.content,
                ),
            });
          }
        }
      },
    };
  },
};

/** Matches an explanation with any source, so that a wrong one is replaced */
const EXPLANATION = /^\/\/ (These tests are|This file is) copied from /;

function getExplanation({ from, version }: Block, filename: string) {
  const sourcePath = resolve(dirname(filename), from);
  const sourcePackage = findPackageRoot(sourcePath);
  const source =
    sourcePackage === findPackageRoot(filename)
      ? basename(sourcePath)
      : basename(sourcePackage);

  return version === undefined
    ? `// This file is copied from \`${source}\`. Edit it there, then run \`pnpm -w sync-tests\``
    : `// These tests are copied from \`${source}\`. Edit them there, then run \`pnpm -w sync-tests\``;
}

function getLineAbove(text: string, position: number) {
  const end = Math.max(position - 1, 0);
  const start = text.lastIndexOf('\n', end - 1) + 1;
  const line = text.slice(start, end).trimEnd();
  return { text: line, start, end: start + line.length };
}

function getExpectedContent(
  { from, version }: Block,
  filename: string,
): { content: string } | { error: string } {
  const sourcePath = resolve(dirname(filename), from);
  if (!existsSync(sourcePath)) {
    return { error: `Can not find ${from}` };
  }
  const source = normalizeLineEndings(readFileSync(sourcePath, 'utf8'));

  if (version === undefined) {
    return { content: `${removeMarkers(source).trim()}\n` };
  }

  const parsedTests = parseTests(source);
  const [problem] = parsedTests.problems;
  if (problem) {
    const line = source.slice(0, problem.start).split('\n').length;
    return {
      error: `Can not copy tests from ${from}:${line}. ${problem.message}`,
    };
  }

  const content = renderTests(parsedTests, version);
  return { content: content && `${content}\n` };
}

function normalizeLineEndings(text: string) {
  return text.replace(/\r\n/g, '\n');
}
