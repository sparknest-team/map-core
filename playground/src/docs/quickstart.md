# 快速上手（@sparknest/map-core v1.3）

`@sparknest/map-core` v1.3 采用 **「极薄厂商驱动 + 强内核 Facade + 纯值对象 + 按需子路径导出 + 插件化 UI」** 架构。

## 安装

```bash
pnpm add @sparknest/map-core

# 可选：离线中国省市区树兜底
pnpm add @sparknest/area-data
```

## 子路径导出（100% Tree-Shaking）

| 导入路径 | 职责 | 说明 |
| --- | --- | --- |
| `@sparknest/map-core` | 核心 Facade（`createMap`, `createMapServices`, `animateMarker`, `MapError`） | 不含任何厂商代码与控件 CSS |
| `@sparknest/map-core/geo` | 纯地理与几何计算（`transform`, `offsetLngLat`, `computeDistance`, `Bounds`） | 零 DOM，Browser / Node / Worker 通用 |
| `@sparknest/map-core/adcode` | `createAdcodeResolver` 可插拔 6 位行政区划匹配器 | 零全局状态 |
| `@sparknest/map-core/amap` | 高德 JSAPI v2 驱动（支持 `securityJsCode` 与生产推荐 `serviceHost`） | 按需引入 |
| `@sparknest/map-core/qqmap` | 腾讯 2D V2 驱动 | 按需引入 |
| `@sparknest/map-core/qqmapgl` | 腾讯 WebGL `TMap` 驱动（原生 `MultiMarker` 合批图层） | 按需引入 |
| `@sparknest/map-core/google` | Google Maps 现代驱动（`AdvancedMarkerElement` + `Places API (New)`） | 按需引入 |
| `@sparknest/map-core/bmapgl` | 百度 WebGL 驱动 | 按需引入 |
| `@sparknest/map-core/providers` | `loadBuiltinProvider` 动态异步加载路由 | 运行时切换厂商自动拆 chunk |
| `@sparknest/map-core/controls` | Glass Pill 控件插件（按需注入中立 CSS 变量，无需额外引 CSS） | Headless 可选插件 |

## 最小示例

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
  center: [121.473701, 31.230416], // 支持 [lng, lat] 或 { lng, lat }，无需 new LngLat()
  zoom: 15,
  plugins: [controls({ locate: true, zoom: true })],
})

const off = map.on('moveEnd', ({ center, source }) => {
  if (source === 'programmatic') return
  console.log('用户拖动到:', center)
})

const res = await map.search('人民广场')
const geo = await map.reverseGeocode([121.473701, 31.230416])
```

## 无底图纯服务（`createMapServices`）

表单页无需渲染底图时，直接创建纯服务实例：

```ts
import { createMapServices } from '@sparknest/map-core'
import { amap } from '@sparknest/map-core/amap'

const services = await createMapServices({
  provider: amap({ apiKey: AMAP_KEY }),
})
const geo = await services.reverseGeocode([121.473701, 31.230416])
services.destroy()
```
