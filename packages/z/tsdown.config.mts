import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'tsdown';

export default defineConfig([
  {
    entry: { z: 'src/z/exports/everything.ts' },
    format: ['cjs', 'esm'],
    dts: false,
    clean: true,
    // engines.node >=16 makes tsdown target node16, and that downlevel currently
    // drops static class fields. Keep the original syntax instead.
    target: false,
    outExtensions({ format }) {
      return { js: format === 'cjs' ? '.js' : '.mjs' };
    },
  },
  {
    entry: { frontend: 'src/frontend/index.ts' },
    format: ['cjs', 'esm'],
    dts: true,
    minify: true,
    clean: false,
    target: false,
    outExtensions({ format }) {
      return {
        js: format === 'cjs' ? '.js' : '.mjs',
        dts: format === 'es' ? '.d.mts' : '.d.ts',
      };
    },
  },
  {
    entry: { 'z-only-override': 'src/z/exports/only-override.ts' },
    format: ['esm'],
    dts: { dtsOnly: true },
    clean: false,
    target: false,
    outExtensions() {
      return { dts: '.d.ts' };
    },
    onSuccess() {
      copyFileSync('dist/frontend.d.ts', 'frontend.d.ts');
      writeFileSync(
        'dist/z.d.ts',
        readFileSync('z.d.ts', 'utf8').replaceAll('./dist', '.'),
      );
    },
  },
]);
