import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.spec.ts'],
    coverage: {
      include: ['src/**/*.(t|j)s'],
    },
  },
  // Vitest doesn't support `emitDecoratorMetadata`, which NestJS needs
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
