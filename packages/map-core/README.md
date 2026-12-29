# @sparknest/map-core

多厂商地图适配核心包：以统一的 API 面向 AMap / QQ Map / Google Maps / Baidu MapGL，覆盖地图实例、覆盖物、坐标转换、关键词建议与逆地理解析。

**设计原则：代码零秘密。** 包内不内置任何厂商 key、内部端点或默认密钥——全部由使用方在运行时注入。零运行时依赖。

## 安装

```bash
pnpm add @sparknest/map-core
```

## 快速上手

```ts
import { createMapContext } from '@sparknest/map-core'

const { Map, LngLat, createSearchService } = await createMapContext({
  vendor: 'amap',              // 'amap' | 'qqmap' | 'google' | 'bmapgl'
  key: AMAP_KEY,               // 厂商 JSAPI key，必填，来源只能是外部
  securityJsCode: AMAP_SEC,    // 高德 2021-12 后申请的 key 必须配置
})

const map = new Map({
  zoom: 15,
  center: new LngLat(116.307503, 39.984104),
  container: document.getElementById('map')!,
})

// 搜索 + 逆地理
const search = createSearchService({
  request,                                   // RequestAdapter，见下文
  geocoder: { endpoint: '/api/map/rgeo' },   // 逆地理策略，见下文
  complete: (result, status) => {
    result.list.forEach(poi => console.log(poi.name, poi.address))
  },
})
search.search('人民广场')
const geo = await search.geocoder(116.3976, 39.9089)  // → { address, city, adcode, ... }
```

`MapContext` 持有该厂商的全套工厂（`Map` / `LngLat` / `Marker` / `InfoWindow` / `Polyline` / `Polygon` / `Bounds` / `Pixel` / `Size` / `Offset`）与坐标工具 `ctx.tools`（bd09 ⇄ gcj02 ⇄ wgs84）。同一页面可创建多个不同厂商的 context。

## 请求适配器（RequestAdapter）

包内所有 HTTP/JSONP 请求都经由 `RequestAdapter` 出口，由使用方注入（对接业务网关的鉴权头、前缀、token 刷新等）：

```ts
import { createRequestAdapter, fetchRequestAdapter } from '@sparknest/map-core'

// 方式一：直接使用零依赖默认实现（fetch + jsonp）
createMapContext({ vendor: 'amap', key, request: fetchRequestAdapter })

// 方式二：包装业务请求层
const request = createRequestAdapter({
  get: (url, options) => myFetch.get(withGatewayPrefix(url), options),
  jsonp: (url, options) => myJsonp(url, options),
})
```

## 逆地理解析三级策略

`createSearchService({ geocoder })` 的 `geocoder` 选项按优先级三选一，**全部显式配置才启用，无隐式回退**：

| 优先级 | 配置 | 说明 |
| --- | --- | --- |
| 1 | `handler: (lng, lat) => Promise` | 业务完全接管（推荐对接自有地理编码服务） |
| 2 | `endpoint: string` | 业务网关代理端点，需注入 `request`；响应默认兼容 `{ data: {...} }` 与平铺形状，可用 `responseMapper` 定制 |
| 3 | `vendorDirect: { key }` | 厂商 WebService 直连（需 Web 服务 key，与 JSAPI key 不同）。amap 走 REST；qqmap 要求 `request.jsonp`；bmapgl 走 SDK 自带 Geocoder；**google 不支持** |

所有层级返回的经纬度一律使用调用方原始值，避免厂商坐标系转换偏差。`geocoderDebounceMs`（默认 200）内的连续调用会合并为一次请求并共享结果。

## 厂商能力矩阵

| 能力 | amap | qqmap | google | bmapgl |
| --- | --- | --- | --- | --- |
| Map / LngLat / Marker / InfoWindow / Polyline | ✓ | ✓ | ✓ | ✓ |
| Polygon | ✓ | ✗ | ✓ | ✗ |
| 关键词建议 | AutoComplete | SearchService | AutocompleteService | LocalSearch（需传 map） |
| 惰性详情 `poi.updatePlaceDetail()` | ✗ | ✗ | ✓ | ✗ |
| geocoder 厂商直连 | REST | JSONP | ✗ | SDK Geocoder |

## Key 安全须知

浏览器端 JSAPI key 天然对用户可见，这不是本包的缺陷而是平台特性。请务必：

1. 在厂商后台为 key 配置**域名（referer）白名单**，限制滥用范围；
2. 高德新 key 配套 `securityJsCode`（通过 config 注入，包负责写入 `window._AMapSecurityConfig`）；
3. 逆地理等敏感能力优先走 `handler` / `endpoint` 代理到服务端，由服务端持有 Web 服务 key；
4. key 泄露后立即在厂商后台轮换。

## License

MIT
