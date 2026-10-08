import { defineConfig } from 'vitest/config'

export default defineConfig({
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
