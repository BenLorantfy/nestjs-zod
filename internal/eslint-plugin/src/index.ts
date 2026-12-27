import type { ESLint } from 'eslint';
import { requireVersionTag } from './rules/require-version-tag';
import { syncTests } from './rules/sync-tests';

const plugin: ESLint.Plugin = {
  meta: { name: '@nest-zod/eslint-plugin' },
  rules: {
    'require-version-tag': requireVersionTag,
    'sync-tests': syncTests,
  },
};

export default plugin;
