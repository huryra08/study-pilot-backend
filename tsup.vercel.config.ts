import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { handler: 'src/app.ts' },
  format: ['esm'],
  target: 'node20',
  outDir: 'api',
  clean: false,
  bundle: true,
  splitting: false,
  noExternal: [/.*/],
  external: ['@prisma/client', 'pg', 'pg-native'],
  banner: {
    js: `import { createRequire } from 'module'; const require = createRequire(import.meta.url);`,
  },
})