import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string }

export default defineConfig({
  define: {
    __MAP_CORE_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    environment: 'node',
    environmentOptions: {
      happyDOM: {
        settings: {
          // 单测禁止真实拉取外部 script：加载器测试必须离线确定性运行
          disableJavaScriptFileLoading: true,
          disableCSSFileLoading: true,
        },
      },
    },
    include: ['test/**/*.spec.ts'],
  },
})
