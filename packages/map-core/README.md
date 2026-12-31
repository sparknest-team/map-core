# @sparknest/map-core

树摇友好、严格实例隔离、纯值对象驱动的多厂商地图核心 SDK（v1.3）。统一覆盖 **AMap（高德） / QQMap（腾讯 2D V2） / QQMap GL（腾讯 WebGL `TMap`） / Google Maps（现代 `AdvancedMarkerElement` & `Places API (New)`） / Baidu MapGL（百度 WebGL）**。

**核心原则**：零秘密、零运行时外部依赖、零外部 CSS 引入、零全局 CRS/adcode 单例、开放式 Driver SPI。

## 安装

```bash
pnpm add @sparknest/map-core
pnpm add @sparknest/area-data # 可选：离线中国省市区树兜底
```

## 快速上手

```ts
import { createMap } from '@sparknest/map-core'
import { amap } from '@sparknest/map-core/amap'
import { controls } from '@sparknest/map-core/controls'

const map = await createMap({
  container: '#map',
  provider: amap({
    apiKey: AMAP_KEY,
    serviceHost: 'https://your-domain.com/_AMapService', // 生产推荐 Nginx 代理模式
  }),
  center: [121.473701, 31.230416],
  zoom: 15,
  plugins: [controls({ locate: true, zoom: true })],
})

map.on('moveEnd', ({ center, source }) => {
  if (source === 'programmatic') return
  console.log('用户拖动结束:', center)
})

const res = await map.search('人民广场')
const geo = await map.reverseGeocode([121.473701, 31.230416])
```

## 子路径导出

- `@sparknest/map-core` — 核心 Facade（`createMap`, `createMapServices`, `animateMarker`, `MapError`）
- `@sparknest/map-core/amap` | `/qqmap` | `/qqmapgl` | `/google` | `/bmapgl` — 按需引入单厂商驱动
- `@sparknest/map-core/providers` — `loadBuiltinProvider` 动态懒加载路由
- `@sparknest/map-core/controls` — Glass Pill 控件插件（按需注入中立 CSS 变量）
- `@sparknest/map-core/geo` — 纯地理与几何计算函数
- `@sparknest/map-core/adcode` — 可插拔 6 位 `adcode` 解析器

## AI 辅助开发（MCP）

```bash
npx -y @sparknest/map-core-mcp
```

## License

MIT
