import type { ESLint } from 'eslint';
import { requireFileCopies } from './rules/require-file-copies.ts';
import { requireVersionTag } from './rules/require-version-tag.ts';
import { syncTests } from './rules/sync-tests.ts';

const plugin: ESLint.Plugin = {
  meta: { name: '@nest-zod/eslint-plugin' },
  rules: {
    'require-file-copies': requireFileCopies,
    'require-version-tag': requireVersionTag,
    'sync-tests': syncTests,
  },
};

export default plugin;
