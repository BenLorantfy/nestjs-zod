import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { globals: true, root: './' },
  // Vitest doesn't support `emitDecoratorMetadata`, which NestJS needs
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
