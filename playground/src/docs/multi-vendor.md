# 多厂商同页并存与状态机

在跨国业务（国内高德/腾讯 + 海外 Google）或多源比对后台中，往往需要在**同一个页面甚至同一屏**同时加载并运行多个地图厂商的实例。

## 解构式 `MapContext` 架构

`@sparknest/map-core` 不在包顶层暴露全局可变单例 `Map` / `LngLat`，而是每次调用 `createMapContext({ vendor, ... })` 返回该厂商专属的强类型上下文。你可以直接在解构时重命名，彻底杜绝全局命名空间互相覆盖：

```ts
import { createMapContext } from '@sparknest/map-core'

const [amapCtx, googleCtx] = await Promise.all([
  createMapContext({ vendor: 'amap', apiKey: AMAP_KEY, securityJsCode: AMAP_SEC }),
  createMapContext({ vendor: 'google', apiKey: GOOGLE_KEY }), // 默认自动使用 wgs84
])

const { Map: AmapMap, LngLat: AmapLngLat } = amapCtx
const { Map: GoogleMap, LngLat: GoogleLngLat } = googleCtx

const mapCN = new AmapMap({
  container: elLeft,
  center: new AmapLngLat(121.4737, 31.2304),
  zoom: 14,
})

const mapGlobal = new GoogleMap({
  container: elRight,
  center: new GoogleLngLat(139.7454, 35.6585),
  zoom: 14,
})
```

## 跨厂商值对象互操作与安全护栏

1. **跨 Context 共享 `ILngLat` 值对象自动转换**：
   当你把 `amapMap.getCenter()`（`vendor === 'amap'`）直接传给 `googleMap.setCenter(pt)` 或 `new googleCtx.Marker({ position: pt })` 时，SDK 内部的 `unwrapVendorLngLat` 会识别出跨厂商值对象，自动按数值提取并在目标厂商侧重新构造原生 `google.maps.LatLng`，绝不会因原生原型不匹配而崩溃。
2. **跨厂商覆盖物误挂即时拦截**：
   如果误将 Google 的 `Marker` 挂载到高德的 `Map` 实例上（`new googleCtx.Marker({ map: amapMap })`），SDK 会立刻抛出语义清晰的 `MapConfigError`，防止产生难以排查的第三方 SDK 内部空指针异常。

## 按厂商隔离的 SDK 加载状态机

每个厂商拥有独立的加载状态机（`'idle' | 'loading' | 'loaded' | 'failed'`），支持并发去重、超时控制与指数退避重试：

```ts
import { getSdkState, getAllSdkStates, onSdkStatusChange } from '@sparknest/map-core'

// 1. 订阅所有厂商（或指定厂商）的加载生命周期，适合接入 APM 监控埋点
const unsubscribe = onSdkStatusChange((state) => {
  console.log(`[SDK ${state.vendor}] status=${state.status}`, state.error ?? '')
})

// 2. 按需查询单个厂商或全量厂商状态快照
console.log(getSdkState('amap').status) // 'loaded'
console.log(getAllSdkStates())
// { amap: { vendor: 'amap', status: 'loaded', ... }, google: { vendor: 'google', status: 'loaded', ... } }
```
