/**
 * A generated block, e.g.
 *
 * ```ts
 * // sync-tests:start from=../../e2e-zod-latest-nest-latest/src/openapi.test.ts version=3
 * // sync-tests:end
 * ```
 */
export interface Block {
  from: string;
  /** If missing, the whole file is copied */
  version?: string;
  /** Position of the start marker */
  markerStart: number;
  markerEnd: number;
  /** Position of everything between the two markers */
  contentStart: number;
  contentEnd: number;
}

export interface BlockProblem {
  message: string;
  start: number;
  end: number;
}

const MARKER = /^\/\/ sync-tests:(\S*)[ \t]*(.*?)[ \t]*\r?$/gm;

export function parseBlocks(text: string) {
  const blocks: Block[] = [];
  const problems: BlockProblem[] = [];
  let openBlock: Block | undefined;

  for (const match of text.matchAll(MARKER)) {
    const [marker, type, rawOptions] = match;
    const start = match.index;
    const end = start + marker.trimEnd().length;

    if (type === 'start') {
      if (openBlock) problems.push(missingEnd(openBlock));

      const options = parseOptions(rawOptions);
      if (!options) {
        problems.push({
          message:
            'Expected `// sync-tests:start from=<path>`, optionally followed by `version=<version>`',
          start,
          end,
        });
        openBlock = undefined;
        continue;
      }
      const lineEnd = text.indexOf('\n', end);
      const contentStart = lineEnd === -1 ? text.length : lineEnd + 1;
      openBlock = {
        ...options,
        markerStart: start,
        markerEnd: end,
        contentStart,
        contentEnd: contentStart,
      };
    } else if (type === 'end') {
      if (openBlock) {
        blocks.push({ ...openBlock, contentEnd: start });
      } else {
        problems.push({
          message: 'There is no matching `// sync-tests:start` marker',
          start,
          end,
        });
      }
      openBlock = undefined;
    } else if (type !== 'expected-versions') {
      // `expected-versions` is the tag above a test, see `parse-tests.ts`
      problems.push({ message: 'Unknown sync-tests marker', start, end });
    }
  }

  if (openBlock) problems.push(missingEnd(openBlock));

  return { blocks, problems };
}

/**
 * Removes all markers and tags, and the explanations above them. In a copy of a
 * whole file they would be read as blocks inside the block.
 */
export function removeMarkers(text: string) {
  return text
    .replace(
      /^\/\/ (?:These tests are|This file is) copied from .*\n(?=\/\/ sync-tests:start )/gm,
      '',
    )
    .replace(/^[ \t]*\/\/\s*sync-tests:.*(?:\n|$)/gm, '');
}

function missingEnd({ markerStart, markerEnd }: Block): BlockProblem {
  return {
    message: 'There is no matching `// sync-tests:end` marker',
    start: markerStart,
    end: markerEnd,
  };
}

function parseOptions(rawOptions: string) {
  const options = new Map<string, string>();
  for (const option of rawOptions.split(/\s+/)) {
    const [, key, value] = /^(from|version)=(.+)$/.exec(option) ?? [];
    if (!key || options.has(key)) return undefined;
    options.set(key, value);
  }
  const from = options.get('from');
  return from ? { from, version: options.get('version') } : undefined;
}
