import { readFileSync } from 'node:fs'
import { defineConfig } from 'tsup'

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string }

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'entries/geo': 'src/entries/geo.ts',
    'entries/adcode': 'src/entries/adcode.ts',
    'entries/controls': 'src/entries/controls.ts',
    'entries/amap': 'src/entries/amap.ts',
    'entries/qqmap': 'src/entries/qqmap.ts',
    'entries/qqmapgl': 'src/entries/qqmapgl.ts',
    'entries/google': 'src/entries/google.ts',
    'entries/bmapgl': 'src/entries/bmapgl.ts',
    'entries/providers': 'src/entries/providers.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  splitting: true,
  sourcemap: true,
  clean: true,
  target: 'es2020',
  define: {
    __MAP_CORE_VERSION__: JSON.stringify(pkg.version),
  },
})
