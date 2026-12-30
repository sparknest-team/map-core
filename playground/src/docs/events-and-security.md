# 事件桥与安全规范

## 统一点击事件载荷 `MapClickEvent`

部分原生地图 SDK 的点击事件对象命名容易混淆（例如有的叫 `e.lnglat`，有的叫 `e.latLng`，且腾讯/Google 原生构造器参数顺序为 `(lat, lng)` 与高德/百度的 `(lng, lat)` 相反）。

`@sparknest/map-core` 在所有 `Map` 与 `Marker` 的 `click` 事件中将其统一封装为标准 `MapClickEvent`，经度一律为 `lng`、纬度一律为 `lat`：

```ts
export interface MapClickEvent {
  /** 标准统一坐标实例（推荐） */
  lngLat: ILngLat
  /** 经度（遵循当前 coordinateType） */
  lng: number
  /** 纬度（遵循当前 coordinateType） */
  lat: number
  /** 容器像素坐标（若底层事件提供） */
  pixel?: IPixel
  /** 兼容别名，与 lngLat 指向同一实例 */
  latLng: ILngLat
  /** 厂商原始事件对象透传 */
  originalEvent?: unknown
}
```

## 现代化事件桥 `MapEventBridge`

除了直接在实例上调用 `map.on(event, fn, ctx)` / `map.off(event, fn, ctx)` 外，推荐使用 `createEventBridge(target)` 管理生命周期：

- `subscribe<T>(event, fn)` 返回 `{ unsubscribe() }` 句柄，无需手动保存回调引用。
- `once<T>(event, timeoutMs?)` 返回 `Promise<T>`，支持毫秒级超时自动解绑。
- `bridge.destroy()` 在组件卸载时一键清空全部监听器并拒绝未决 `once`，彻底杜绝内存泄漏。

```ts
import { createEventBridge, type MapClickEvent } from '@sparknest/map-core'

const bridge = createEventBridge(map)

// 1. 订阅点击事件（支持泛型推导 MapClickEvent）
const sub = bridge.subscribe<MapClickEvent>('click', ({ lng, lat, pixel }) => {
  console.log('点击经纬度:', lng, lat, '像素:', pixel?.toString())
})

// 2. Promise 化等待下一次地图缩放结束（带 10 秒超时）
await bridge.once('zoomend', 10_000)

// 3. 页面/组件销毁时一键清理所有监听
sub.unsubscribe()
bridge.destroy()
map.destroy()
```

## CSP / Trusted Types 与密钥安全规范

1. **CSP `nonce` 全链路支持**：
   在启用了严格 Content-Security-Policy 的宿主中，向 `createMapContext({ vendor, apiKey, loader: { nonce: 'server-nonce' } })` 传入 `nonce`，SDK 注入厂商 `<script>` 标签以及按需注入 `<style id="sparknest-map-core-style">` 时均会自动携带该 `nonce`。
2. **Trusted Types 兼容**：
   加载器支持通过 `trustedTypesPolicy` 接入宿主 `TrustedScriptURL` 策略。
3. **高德安全密钥生产规范**：
   本地调试可使用 `securityJsCode`；**生产环境强烈建议改配 `serviceHost: 'https://your-domain.com/_AMapService'`** 由反向代理附加 `jscode`，避免在前端产物中暴露明文安全密钥。
4. **严禁硬编码 Key**：
   仓库与包产物中不包含任何厂商 Key，请始终通过环境变量或运行时配置中心下发。
