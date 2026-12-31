# 坐标系与四端自动转换

不同地图厂商底层的瓦片与拾取坐标系各不相同。`@sparknest/map-core` 在所有进出边界（`LngLat`、`Map`、`Marker`、`Polyline`、`Polygon`、`Bounds`、`SearchService.search`、`SearchService.geocoder`）统一建立了**双向无损坐标转换层**。

## 四大厂商默认坐标系矩阵

| 厂商 (`vendor`) | 底层原生坐标系 (`NATIVE_VENDOR_CRS`) | SDK 默认对外坐标系 (`DEFAULT_VENDOR_CRS`) | 默认行为说明 |
| --- | --- | --- | --- |
| `amap`（高德） | `gcj02` | **`gcj02`** | 原生即火星坐标系，默认零开销直通 |
| `qqmap`（腾讯 2D） | `gcj02` | **`gcj02`** | 原生即火星坐标系，默认零开销直通 |
| `qqmapgl`（腾讯 GL） | `gcj02` | **`gcj02`** | 原生即火星坐标系，默认零开销直通 |
| `bmapgl`（百度） | `bd09` | **`gcj02`** | 进出自动执行 `GCJ-02 ⇄ BD-09`，业务可与高德/腾讯共用同一套坐标库 |
| `google`（谷歌） | `wgs84` | **`wgs84`** | 主要用于海外业务，默认保持原始 `WGS-84` 坐标不转换 |

## 任意厂商自由指定 `coordinateType`

如果业务数据库统一存储了 `bd09`（百度坐标）或 `wgs84`（GPS 硬件原始坐标），你可以在**任意厂商**（包括高德 `amap` 和腾讯 `qqmap`）上显式指定 `coordinateType`，SDK 会在底层自动完成全部转换：

```ts
// 示例 1：业务存的是 BD-09 坐标，但想渲染在高德或腾讯地图上
const amapBdCtx = await createMapContext({
  vendor: 'amap', // 或 'qqmap'
  apiKey: AMAP_KEY,
  coordinateType: 'bd09',
})
// 传入 BD-09 坐标 -> 底层自动转为 GCJ-02 渲染在正确位置；map.getCenter() / 搜索结果 / 点击事件对外一律返回 BD-09！
const pt = new amapBdCtx.LngLat(116.403963, 39.915119)

// 示例 2：在百度地图上关闭转换，直接输入输出原始 BD-09 坐标
const bmapRawCtx = await createMapContext({
  vendor: 'bmapgl',
  apiKey: BMAP_AK,
  coordinateType: 'bd09',
})

// 示例 3：Google Maps 默认即为原始 'wgs84'（海外零偏移）
const googleCtx = await createMapContext({
  vendor: 'google',
  apiKey: GOOGLE_KEY,
  // coordinateType 默认为 'wgs84'
})
```

## 防止二次偏移闭环保证

无论是 `map.on('click', e => ...)` 拾取的 `e.lngLat`、`SearchService.search()` 返回的 `PoiInfo` 经纬度，还是 `map.getCenter()` / `bounds.getNorthEast()`，SDK 都严格保证：

1. **进入厂商原生 API 前**：`externalCrs -> nativeCrs`（`toVendorNativeCoords`）
2. **从厂商原生对象读出时**：`nativeCrs -> externalCrs`（`fromVendorNativeCoords`）
3. **同坐标系零损耗**：当 `coordinateType === NATIVE_VENDOR_CRS[vendor]` 时直接原样返回数值，不做任何三角函数运算。

## 离线坐标互转工具 `tools`

脱离地图实例时，也可直接使用内置的纯数学坐标转换与球面计算工具：

```ts
import { tools } from '@sparknest/map-core'

// 任意坐标系互转：'wgs84' | 'gcj02' | 'bd09'
const [gcjLng, gcjLat] = tools.transform(116.404, 39.915, 'bd09', 'gcj02')
const [wgsLng, wgsLat] = tools.gcj02ToWgs84([121.4737, 31.2304])

// Haversine 球面大圆精确测距（单位：米）
const meters = tools.computeDistanceMeters(116.3974, 39.9092, 121.4737, 31.2304)

// 按东向 / 北向米数计算偏移后的经纬度
const [nextLng, nextLat] = tools.offsetLngLatMeters(116.3974, 39.9092, 500, 300)
```
