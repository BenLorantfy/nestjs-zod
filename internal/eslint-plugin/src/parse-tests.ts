import ts from 'typescript';
import { parseBlocks } from './parse-blocks.ts';

/**
 * A test, together with the `// sync-tests:copy-to ...` tag that says which other versions
 * of zod it should be copied to. A `describe` with a tag is also treated as a
 * single test, since everything inside it is copied.
 */
interface TestNode {
  kind: 'test';
  start: number;
  end: number;
  tag?: Tag;
}

interface DescribeNode {
  kind: 'describe';
  start: number;
  end: number;
  bodyStart: number;
  bodyEnd: number;
  children: Node[];
}

/** Anything else, e.g. imports, `beforeEach`, or helper functions */
interface OtherNode {
  kind: 'other';
  start: number;
  end: number;
}

type Node = (TestNode | DescribeNode | OtherNode) & {
  /** Where the comments above the node start, or `start` if it has none */
  commentsStart: number;
};

export interface Tag {
  versions: string[];
  start: number;
  end: number;
}

export interface Problem {
  message: string;
  start: number;
  end: number;
}

export interface ParsedTests {
  text: string;
  nodes: Node[];
  tags: Tag[];
  problems: Problem[];
}

const TAG_COMMENT = /^\/\/\s*sync-tests:copy-to(?:\s+(.*))?$/;
const TAG_LINE = /^[ \t]*(\/\/\s*sync-tests:copy-to\b.*)$/gm;

/**
 * Finds the tests in a file. Tests inside a generated block are ignored, since
 * they are copies that should be tagged and copied from their own source.
 */
export function parseTests(text: string): ParsedTests {
  const { blocks } = parseBlocks(text);
  const sourceFile = ts.createSourceFile(
    'source.ts',
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const tags: Tag[] = [];
  const problems: Problem[] = [];
  const taggedDescribes: { start: number; end: number }[] = [];

  function parseStatement(statement: ts.Statement): Node {
    const start = statement.getStart(sourceFile);
    const end = statement.getEnd();
    // Comments up to the end of a block belong to that block
    const comments = (
      ts.getLeadingCommentRanges(text, statement.getFullStart()) ?? []
    ).filter(
      ({ pos }) =>
        !blocks.some(
          ({ contentEnd }) => pos <= contentEnd && contentEnd < start,
        ),
    );
    const base = { start, end, commentsStart: comments[0]?.pos ?? start };

    const call =
      ts.isExpressionStatement(statement) &&
      ts.isCallExpression(statement.expression)
        ? statement.expression
        : undefined;
    const calleeName = call && getRootName(call);

    if (call && isTestName(calleeName)) {
      const tag = parseTag(comments[comments.length - 1], start);
      if (!tag) {
        problems.push({
          message: `${describeTest(call)} needs a tag directly above it, or above the \`describe\` around it, that says which other versions of zod it runs on, e.g. \`// sync-tests:copy-to 4.0.0\`, or \`// sync-tests:copy-to none\``,
          start,
          end: call.expression.getEnd(),
        });
      }
      return { kind: 'test', tag, ...base };
    }

    if (call && calleeName === 'describe') {
      const tag = parseTag(comments[comments.length - 1], start);
      if (tag) {
        taggedDescribes.push({ start, end });
        return { kind: 'test', tag, ...base };
      }

      const callback = call.arguments[call.arguments.length - 1];
      if (
        callback &&
        (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) &&
        ts.isBlock(callback.body)
      ) {
        return {
          kind: 'describe',
          bodyStart: callback.body.getStart(sourceFile) + 1,
          bodyEnd: callback.body.getEnd() - 1,
          children: callback.body.statements.map(parseStatement),
          ...base,
        };
      }
    }

    reportNestedTests(statement);
    return { kind: 'other', ...base };
  }

  function parseTag(
    comment: ts.CommentRange | undefined,
    testStart: number,
  ): Tag | undefined {
    if (!comment) return undefined;
    const match = TAG_COMMENT.exec(text.slice(comment.pos, comment.end).trim());
    const isDirectlyAbove = /^\r?\n[ \t]*$/.test(
      text.slice(comment.end, testStart),
    );
    if (!match || !isDirectlyAbove) return undefined;

    const tag = {
      versions: (match[1] ?? '').split(',').map((version) => version.trim()),
      start: comment.pos,
      end: comment.end,
    };
    tags.push(tag);

    if (tag.versions.includes('')) {
      problems.push({
        message:
          'List the versions separated by commas, or use `// sync-tests:copy-to none`',
        start: tag.start,
        end: tag.end,
      });
    } else if (tag.versions.includes('none')) {
      if (tag.versions.length > 1) {
        problems.push({
          message: '`none` can not be combined with other versions',
          start: tag.start,
          end: tag.end,
        });
      }
      tag.versions = [];
    }
    return tag;
  }

  // Tests can only be copied from the top level or from a `describe`, so a test
  // anywhere else (e.g. in a loop) would silently be left out of the copies
  function reportNestedTests(node: ts.Node) {
    ts.forEachChild(node, function visit(child) {
      if (ts.isCallExpression(child) && isTestName(getRootName(child))) {
        problems.push({
          message:
            'Tests must be at the top level of the file or directly inside a `describe`, otherwise they can not be copied to other versions',
          start: child.getStart(sourceFile),
          end: child.expression.getEnd(),
        });
        return;
      }
      ts.forEachChild(child, visit);
    });
  }

  function isInBlock(position: number) {
    return blocks.some(
      ({ contentStart, contentEnd }) =>
        contentStart <= position && position < contentEnd,
    );
  }

  const nodes = sourceFile.statements
    .filter((statement) => !isInBlock(statement.getStart(sourceFile)))
    .map(parseStatement);

  for (const match of text.matchAll(TAG_LINE)) {
    const end = match.index + match[0].length;
    const start = end - match[1].length;
    if (!isInBlock(start) && !tags.some((tag) => tag.start === start)) {
      problems.push({
        message: taggedDescribes.some(
          (describe) => describe.start < start && start < describe.end,
        )
          ? 'The `describe` around this tag already has a tag, which applies to everything inside it. Remove one of them'
          : 'This tag is not directly above a test or `describe`',
        start,
        end,
      });
    }
  }

  return { text, nodes, tags, problems };
}

/**
 * Returns the source code of the tests that are tagged with `version`. Imports
 * and other top level code are left out, since each file has its own.
 */
export function renderTests({ text, nodes }: ParsedTests, version: string) {
  return renderNodes(nodes.filter((node) => node.kind !== 'other'));

  function renderNodes(candidates: Node[]) {
    let output = '';
    let skippedNode = false;

    for (const node of candidates) {
      const rendered = renderNode(node);
      if (rendered === undefined) {
        skippedNode = true;
        continue;
      }
      if (output) {
        output += skippedNode || hasBlankLineAbove(node) ? '\n\n' : '\n';
      }
      output += rendered;
      skippedNode = false;
    }

    return output;
  }

  function renderNode(node: Node): string | undefined {
    const comments = text.slice(
      getLineStart(node.commentsStart),
      node.kind === 'test' && node.tag
        ? getLineStart(node.tag.start)
        : getLineStart(node.start),
    );
    const indent = text.slice(getLineStart(node.start), node.start);

    switch (node.kind) {
      case 'other':
        return comments + indent + text.slice(node.start, node.end);
      case 'test':
        return node.tag?.versions.includes(version)
          ? comments + indent + text.slice(node.start, node.end)
          : undefined;
      case 'describe':
        return hasMatchingTest(node)
          ? [
              comments + indent + text.slice(node.start, node.bodyStart),
              renderNodes(node.children),
              indent + text.slice(node.bodyEnd, node.end),
            ].join('\n')
          : undefined;
    }
  }

  function hasMatchingTest(node: Node): boolean {
    return node.kind === 'describe'
      ? node.children.some(hasMatchingTest)
      : node.kind === 'test' && !!node.tag?.versions.includes(version);
  }

  function getLineStart(position: number) {
    return text.lastIndexOf('\n', position - 1) + 1;
  }

  function hasBlankLineAbove(node: Node) {
    return /\n[ \t]*\n[ \t]*$/.test(text.slice(0, node.commentsStart));
  }
}

/** Gets `test` from `test(...)`, `test.only(...)` and `test.each(...)(...)` */
function getRootName(call: ts.CallExpression): string | undefined {
  let expression: ts.Expression = call.expression;
  while (
    ts.isPropertyAccessExpression(expression) ||
    ts.isCallExpression(expression) ||
    ts.isTaggedTemplateExpression(expression)
  ) {
    expression = ts.isTaggedTemplateExpression(expression)
      ? expression.tag
      : expression.expression;
  }
  return ts.isIdentifier(expression) ? expression.text : undefined;
}

function isTestName(name: string | undefined) {
  return name === 'test' || name === 'it';
}

function describeTest(call: ts.CallExpression) {
  const title = call.arguments[0];
  return title && ts.isStringLiteralLike(title)
    ? `Test '${title.text}'`
    : 'This test';
}
