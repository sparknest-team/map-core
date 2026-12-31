# 标准 API 手册（v1.3）

## `createMap(options)` → `Promise<MapInstance>`

主要配置：`container`, `provider`, `center`, `zoom`, `pitch`, `rotation`, `mapStyle`, `coordinateType`, `autoResize` (默认 `true`), `dragEnable`, `zoomEnable`, `scrollWheelZoom`, `doubleClickZoom`, `keyboardEnable`, `geocoder`, `search`, `adcodeResolver`, `locator`, `plugins`, `signal`。

## `MapInstance` 方法与属性

- **相机与视口**：`getCamera()`, `setCamera(opts)`, `getBounds()`, `fitBounds(bounds, opts)`, `resize()`, `project(lngLat)`, `unproject(point)`
- **事件**：`on(event, listener, { signal }) => unsubscribe`, `off(event, listener)`, `once(event, { timeoutMs, signal })`
- **交互**：`setInteraction(opts)`
- **定位与全屏**：`locate(opts)`, `setFullscreen(bool)`, `isFullscreen()`
- **覆盖物**：`addMarker(opts)`, `addMarkerLayer(opts)`, `addPolyline(opts)`, `addPolygon(opts)`, `addCircle(opts)`, `addInfoWindow(opts)`, `clearInfoWindows()`, `clearOverlays()`
- **地理服务**：`search(keyword, opts)`, `resolvePoiDetail(poi, opts)`, `reverseGeocode(pos, opts)`
- **插件与逃生口**：`use(plugin)`, `getNativeInstance<T>()`, `destroy()`

## 统一轨迹动画（`animateMarker`）

```ts
import { animateMarker } from '@sparknest/map-core'

const anim = animateMarker(marker, [[116.39, 39.9], [116.4, 39.91]], {
  speedMetersPerSec: 80, // 或 durationMs: 3000
  autoRotation: true,
  loop: false,
  signal: ac.signal,
})
anim.pause()
anim.resume()
anim.stop()
await anim.finished
```
