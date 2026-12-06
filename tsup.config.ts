import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { index: 'api/index.ts', server: 'src/server.ts' },
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  clean: true,
  bundle: true,
  splitting: false,
  sourcemap: true,
  // Bundle everything (including node_modules) except packages that must stay external.
  noExternal: [/.*/],
  external: ['@prisma/client', 'pg', 'pg-native'],
  banner: {
    js: `import { createRequire } from 'module'; const require = createRequire(import.meta.url);`,
  },
})