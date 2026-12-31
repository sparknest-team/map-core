# @sparknest/map-core

多厂商地图适配核心包：以统一的解构式 Context API 面向 **AMap（高德） / QQMap（腾讯 2D V2） / QQMap GL（腾讯 WebGL `TMap`） / Google Maps / Baidu MapGL（百度 WebGL）**，覆盖地图实例、全套覆盖物（`Marker` / `InfoWindow` / `Polyline` / `Polygon`）、几何与多端自由坐标转换、现代化事件桥、关键词建议与双层逆地理解析。

**设计原则：代码零秘密、零运行时外部依赖、零外部 CSS 引入、零内置静态大表。** 包内不内置任何厂商密钥或可能随时间过时的静态行政区划字典；内置浮层样式按需在运行时向 `<head>` 单次自动注入（支持 CSP `nonce`）。

## 安装

```bash
pnpm add @sparknest/map-core

# 可选：若需前端离线省市区树兜底（与 SparkNest 组件库 Cascader 同构的 { value, label, children } 格式）
pnpm add @sparknest/area-data
```

## 快速上手（解构式 `MapContext` + 完整类型推导 + 零 CSS 引入）

```ts
import { createMapContext, createEventBridge, type IMap, type MapClickEvent } from '@sparknest/map-core'

const {
  Map,
  LngLat,
  Marker,
  InfoWindow,
  Polygon,
  createSearchService,
} = await createMapContext({
  vendor: 'amap',              // 'amap' | 'qqmap' | 'qqmapgl' | 'google' | 'bmapgl'
  apiKey: AMAP_KEY,            // 厂商 JSAPI Key（必填）
  securityJsCode: AMAP_SEC,    // 高德 JSAPI v2 安全密钥
})

const center = new LngLat(116.397428, 39.90923)
const map: IMap = new Map({
  zoom: 15,
  center,
  container: document.getElementById('map')!,
})

const bridge = createEventBridge(map)
bridge.subscribe<MapClickEvent>('click', ({ lng, lat }) => {
  console.log('clicked:', lng, lat)
})

const search = createSearchService({ map })
const geo = await search.geocoder(116.397428, 39.90923)
```

## 四端自由坐标系与自动转换（`coordinateType`）

任意厂商均可通过 `coordinateType?: 'wgs84' | 'gcj02' | 'bd09'` 指定对外交互坐标系：

| 厂商 | 底层原生坐标系 | 默认对外坐标系 (`DEFAULT_VENDOR_CRS`) | 自定义 `coordinateType` 支持 |
| --- | --- | --- | --- |
| `amap`（高德） | `gcj02` | **`gcj02`** | 支持 `'gcj02' \| 'bd09' \| 'wgs84'` |
| `qqmap`（腾讯 2D V2） | `gcj02` | **`gcj02`** | 支持 `'gcj02' \| 'bd09' \| 'wgs84'` |
| `qqmapgl`（腾讯 WebGL） | `gcj02` | **`gcj02`** | 支持 `'gcj02' \| 'bd09' \| 'wgs84'` |
| `bmapgl`（百度） | `bd09` | **`gcj02`**（自动转换闭环） | 支持 `'gcj02' \| 'bd09' \| 'wgs84'`（设 `'bd09'` 直出原始百度坐标） |
| `google`（谷歌） | `wgs84` | **`wgs84`**（海外原始零偏移） | 支持 `'wgs84' \| 'gcj02' \| 'bd09'` |

> **`qqmap`（2D）与 `qqmapgl`（WebGL）权限差异特别说明**：
> - `qqmap`（2D V2）：仅开启腾讯控制台 `JavaScriptAPI` 即可直接使用内置搜索与逆地理（但客户端不返回 6 位 `adcode`）。
> - `qqmapgl`（WebGL `TMap`）：内部采用 `Map` 级共享 `TMap.MultiMarker` 合批图层管理，且 `TMap.service` 原生实时返回 6 位 `adcode`；由于 `TMap.service.*` 在底层跨域调用腾讯 WebService 接口，若使用其内置客户端检索/逆地理，需在腾讯位置服务控制台为同一个 Key 额外勾选 **「WebServiceAPI（域名白名单）」**，或直接通过 `geocoder.handler` / 上层业务 GIS 接口函数替换（底图渲染与覆盖物不受此项影响）。

## 逆地理解析（`geocoder`）与可插拔 `adcodeResolver`

1. **一级（企业生产首选）`geocoder.handler`**：对接企业自有服务端 GIS 接口，保证 `adcode` 等全部参数实时权威。
2. **二级（默认开启）内置客户端 JSAPI `Geocoder`**：直接复用当前已加载的地图 JSAPI；针对腾讯 V2 / 百度客户端 JSAPI 原生不返回 `adcode` 的情况，可通过 `adcodeResolver: createAdcodeResolver(regionTree)` 外部注入业务省市区级联树（`{ value, label, children }`），或按需引入独立兜底包 `@sparknest/area-data`。

```ts
import { createMapContext, createAdcodeResolver } from '@sparknest/map-core'
import { getChinaAreaOptions } from '@sparknest/area-data' // 或传入业务自有省市区级联树

const ctx = await createMapContext({
  vendor: 'qqmap',
  apiKey: QQ_KEY,
  adcodeResolver: createAdcodeResolver(getChinaAreaOptions()),
})
```

## AI 辅助开发（MCP）

支持直接通过 `npx -y @sparknest/map-core-mcp` 接入 Cursor / Claude Desktop / Antigravity（要求本机 Node.js `>=20.0.0`）。

## License

MIT
