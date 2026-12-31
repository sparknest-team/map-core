# 多厂商并存、现代 Google API 与扩展 SPI

## 动态按需切换厂商（`@sparknest/map-core/providers`）

```ts
import { createMap } from '@sparknest/map-core'
import { loadBuiltinProvider } from '@sparknest/map-core/providers'

const provider = await loadBuiltinProvider(vendor, {
  apiKey,
  serviceHost, // amap 生产代理
  mapId,       // google Vector Map ID（默认 'DEMO_MAP_ID'）
  language,    // google 语言
  region,      // google 区域偏置
})
const map = await createMap({ container: '#map', provider })
```

## Google Maps 现代 API 说明（v1.3）

- 加载方式：`loading=async` + `google.maps.importLibrary('maps' | 'marker' | 'places' | 'geocoding' | 'geometry')`。
- 标记实现：**`AdvancedMarkerElement`**（默认 `mapId: 'DEMO_MAP_ID'`，生产建议在 Google Cloud Console 创建 Vector Map ID 并传入 `google({ apiKey, mapId })`）。
- 检索实现：**Places API (New)**（`AutocompleteSuggestion.fetchAutocompleteSuggestions` + `Place.fetchFields` + `AutocompleteSessionToken`）。需在 Google Cloud Console 启用 **Places API (New)**。
- 预测项通过 `item.needsDetail` 标记，选中后调用 `await map.resolvePoiDetail(item)` 返回全新的不可变 `PoiItem`。

## 腾讯 2D vs WebGL (`qqmapgl`)

- `qqmap`（2D）：仅需控制台开通 `JavaScriptAPI`，但原生无 6 位 `adcode`。
- `qqmapgl`（WebGL `TMap`）：原生支持 `MultiMarker` 合批图层（`capabilities.batchMarkerLayer: true`）和实时 `adcode`，但使用 `TMap.service.*` 时需在控制台为该 Key 勾选 **「WebServiceAPI（域名白名单）」**。

## 开放驱动 SPI（自定义第三方引擎）

实现 `MapProvider` 接口即可接入 MapLibre / 天地图 / Leaflet / 内网私有引擎，并自动获得核心 `CoordCodec`、事件系统、`source` 判定、轨迹动画、`controls()` 插件与统一错误处理。
