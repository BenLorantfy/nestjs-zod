// Runs publint and fails if it reports errors, warnings, or suggestions.
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const { publint } = await import(pathToFileURL(require.resolve('publint')).href);
const { formatMessage } = await import(
  pathToFileURL(require.resolve('publint/utils')).href
);

const { messages, pkg } = await publint();

if (messages.length === 0) {
  console.log('All good!');
  process.exit(0);
}

const groups = [
  ['error', 'Errors:'],
  ['warning', 'Warnings:'],
  ['suggestion', 'Suggestions:'],
];

for (const [type, heading] of groups) {
  const group = messages.filter((message) => message.type === type);
  if (group.length === 0) continue;
  console.log(heading);
  group.forEach((message, index) => {
    console.log(`${index + 1}. ${formatMessage(message, pkg)}`);
  });
}

console.error(`publint found ${messages.length} issue(s).`);
process.exit(1);
