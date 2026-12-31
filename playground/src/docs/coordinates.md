# 坐标系与四端转换（实例级隔离）

v1.3 彻底移除了全局可变单例 `activeVendorCrs`，改为由每个 `MapInstance` / `MapServices` 独立持有的 `CoordCodec`。

## 厂商原生与默认对外坐标系

| 厂商 | 原生坐标系 (`NATIVE_VENDOR_CRS`) | 默认对外 (`DEFAULT_VENDOR_CRS`) | 可覆盖 `coordinateType` |
| --- | --- | --- | --- |
| `amap` | `gcj02` | `gcj02` | `'gcj02' \| 'wgs84' \| 'bd09'` |
| `qqmap` | `gcj02` | `gcj02` | `'gcj02' \| 'wgs84' \| 'bd09'` |
| `qqmapgl` | `gcj02` | `gcj02` | `'gcj02' \| 'wgs84' \| 'bd09'` |
| `bmapgl` | `bd09` | `gcj02` | `'gcj02' \| 'wgs84' \| 'bd09'` |
| `google` | `wgs84` | `wgs84` | `'wgs84' \| 'gcj02' \| 'bd09'` |

## 纯函数几何工具（`@sparknest/map-core/geo`）

```ts
import {
  transform,
  transformTuple,
  offsetLngLat,
  computeDistance,
  computeBearing,
  createBounds,
  extendBounds,
  boundsContains,
  getBoundsCenter,
  getBoundsFromPoints,
} from '@sparknest/map-core/geo'

const gcj = transform([116.391275, 39.906217], 'wgs84', 'gcj02')
const [lng, lat] = transformTuple(116.404, 39.915, 'bd09', 'gcj02')
const next = offsetLngLat(gcj, 300, 200)
const meters = computeDistance(gcj, next)
const bounds = extendBounds(createBounds(gcj, next), [116.41, 39.92])
```
