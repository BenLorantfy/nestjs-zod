import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts', 'src/dto.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  // engines.node >=16 makes tsdown target node16, and that downlevel currently
  // drops static class fields. Keep the original syntax instead.
  target: false,
})
