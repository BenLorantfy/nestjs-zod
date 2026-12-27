import js from "@eslint/js";
import nestZod from "@nest-zod/eslint-plugin";
import globals from "globals";
import tseslint from "typescript-eslint";
import prettierConfig from "eslint-config-prettier";
import { defineConfig } from "eslint/config";

export default defineConfig([
  { files: ["**/*.{js,mjs,cjs,ts,mts,cts}"], plugins: { js }, extends: ["js/recommended"], languageOptions: { globals: globals.node } },
  tseslint.configs.recommended,
  prettierConfig,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["src/**/*.ts"],
    plugins: { "@nest-zod": nestZod },
    rules: { "@nest-zod/sync-tests": "error" },
  },
  {
    files: ["src/**/*.test.ts"],
    ignores: ["src/versions.test.ts"],
    rules: {
      "@nest-zod/require-version-tag": ["error", {
        versions: {
          "3": "../e2e-zod-3-nest-latest",
          "4.0.0": "../e2e-zod-4.0.0-nest-latest",
          "4.0.0/mini": "../e2e-zod-4.0.0-nest-latest",
          mini: ".",
        },
      }],
    },
  },
  {
    files: ["src/**/*.ts"],
    ignores: ["src/versions.test.ts"],
    rules: {
      "@nest-zod/require-file-copies": ["error", {
        copies: ["../e2e-zod-latest-nest-11/src/{file}"],
      }],
    },
  },
]);
