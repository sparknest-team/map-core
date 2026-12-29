/**
 * @sparknest/map-core 公共入口。
 *
 * 快速上手：
 * ```ts
 * import { createMapContext } from '@sparknest/map-core'
 *
 * const ctx = await createMapContext({ vendor: 'amap', key: AMAP_KEY })
 * const map = new ctx.Map({ zoom: 15, center: new ctx.LngLat(116.307, 39.984), container: el })
 * const search = ctx.createSearchService({
 *   request,                                   // RequestAdapter
 *   geocoder: { endpoint: '/api/map/rgeo' },   // 或 handler / vendorDirect
 *   complete: (result, status) => { ... },
 * })
 * search.search('人民广场')
 * ```
 */

// context
export { createMapContext } from './context/create-map-context'
export type { MapContext, MapContextBase, PolygonSupportedVendor } from './context/create-map-context'
export type { MapCoreConfig, MapLoaderOptions } from './context/config'

// loader（高级用法：脱离 context 单独加载 SDK）
export { loadVendorSdk } from './loader/load-vendor-sdk'
export type { LoadVendorSdkOptions } from './loader/load-vendor-sdk'
export { DEFAULT_AMAP_PLUGINS, VENDOR_META } from './loader/vendors'
export type { VendorMeta } from './loader/vendors'
// SDK 状态机（P1：可观测性，支持按 vendor 查询/订阅）
export { getSdkState, getAllSdkStates, onSdkStatusChange, resetSdkState } from './loader/sdk-state'
export type { SdkStatus, SdkState } from './loader/sdk-state'

// 事件协议（P1：on→Subscription / once→Promise）
export { MapEventBridge, createEventBridge } from './events/bridge'
export type { EventSubscription, EventBridgeListener } from './events/bridge'

// request
export type { RequestAdapter, RequestOptions, JsonpOptions } from './request/adapter'
export { createRequestAdapter } from './request/adapter'
export { fetchRequestAdapter } from './request/fetch-adapter'

// models
export { PoiInfo } from './map/base/PoiInfo'
export { SuggestInfo } from './map/base/SuggestInfo'
export { SearchResult } from './map/base/SearchResult'

// search options（geocoder 三级策略）
export type { SearchServiceOptions, GeocoderOptions } from './map/base/SearchServiceBasic'
export { DEFAULT_GEOCODER_RESPONSE_MAPPER } from './map/base/SearchServiceBasic'

// 坐标转换工具
export * as tools from './map/base/location'

// 接口类型
export * from './map/interface'

// errors
export {
  MapError,
  MapConfigError,
  MapNotInitializedError,
  MapLoadError,
  MapLoadTimeoutError,
} from './errors'

export type { VendorId } from './types'

declare const __MAP_CORE_VERSION__: string | undefined

export const VERSION: string =
  typeof __MAP_CORE_VERSION__ !== 'undefined' ? __MAP_CORE_VERSION__ : '0.1.0'
