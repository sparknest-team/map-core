import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@sparknest\/map-core\/(.+)$/,
        replacement: resolve(__dirname, '../packages/map-core/src/entries/$1.ts'),
      },
      {
        find: '@sparknest/map-core',
        replacement: resolve(__dirname, '../packages/map-core/src/index.ts'),
      },
      {
        find: '@sparknest/area-data',
        replacement: resolve(__dirname, '../packages/area-data/src/index.ts'),
      },
    ],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
  },
})
