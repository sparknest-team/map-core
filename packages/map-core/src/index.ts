/**
 * @sparknest/map-core 公共入口。
 *
 * 快速上手：
 * ```ts
 * import { createMapContext } from '@sparknest/map-core'
 *
 * const { Map, LngLat, createSearchService } = await createMapContext({
 *   vendor: 'amap',
 *   apiKey: AMAP_KEY,
 *   securityJsCode: AMAP_SEC,
 * })
 * const map = new Map({ zoom: 15, center: new LngLat(116.307, 39.984), container: el })
 * const search = createSearchService({
 *   complete: (result, status) => { ... },
 * })
 * search.search('人民广场')
 * const geo = await search.geocoder(116.3976, 39.9089) // 默认直接调用内置 JSAPI Geocoder + 6 位 adcode 补齐
 * ```
 */

// context
export { createMapContext } from './context/create-map-context'
export type { MapContext, MapContextBase, PolygonSupportedVendor } from './context/create-map-context'
export type { MapCoreConfig, MapLoaderOptions } from './context/config'

// loader（高级用法：脱离 context 单独加载 SDK）
export { loadVendorSdk } from './loader/load-vendor-sdk'
export type { LoadVendorSdkOptions } from './loader/load-vendor-sdk'
export {
  DEFAULT_AMAP_PLUGINS,
  DEFAULT_QQMAP_LIBRARIES,
  DEFAULT_QQMAPGL_LIBRARIES,
  DEFAULT_GOOGLE_LIBRARIES,
  resolveVendorPlugins,
  VENDOR_META,
} from './loader/vendors'
export type { VendorMeta, VendorUrlOptions } from './loader/vendors'
// SDK 状态机（支持按 vendor 查询/订阅）
export { getSdkState, getAllSdkStates, onSdkStatusChange, resetSdkState } from './loader/sdk-state'
export type { SdkStatus, SdkState } from './loader/sdk-state'

// 事件协议（subscribe→Subscription / once→Promise）
export { MapEventBridge, createEventBridge } from './events/bridge'
export type { EventSubscription, EventBridgeListener } from './events/bridge'

// models
export { PoiInfo } from './map/base/PoiInfo'
export { SuggestInfo } from './map/base/SuggestInfo'
export { SearchResult } from './map/base/SearchResult'

// search & geocoder（handler 自定义接管 + 四端内置 JSAPI Geocoder + 外部可插拔 adcodeResolver）
export type {
  SearchServiceOptions,
  GeocoderOptions,
  GeocoderHandler,
  GeocoderCallContext,
} from './map/base/SearchServiceBasic'
export {
  runSdkGeocoder,
  normalizeGeocoderOutput,
  resolveMissingAdcodeIfConfigured,
} from './map/base/sdk-geocoder'
export {
  createAdcodeResolver,
  setVendorAdcodeResolver,
  getVendorAdcodeResolver,
  resetVendorAdcodeResolvers,
} from './map/base/adcode-resolver'
export type {
  AdcodeResolver,
  AdcodeResolveContext,
  MapRegionOption,
  MapRegionFieldNames,
} from './map/base/adcode-resolver'

// 四端统一坐标系配置与转换边界
export {
  NATIVE_VENDOR_CRS,
  DEFAULT_VENDOR_CRS,
  getVendorCoordinateType,
  setVendorCoordinateType,
  resetVendorCoordinateTypes,
  toVendorNativeCoords,
  fromVendorNativeCoords,
} from './map/base/vendor-coord'

// 样式运行时按需注入（零外部 CSS 依赖，支持 CSP nonce）
export { ensureMapCoreStyle } from './style/inject-style'

// 坐标转换与球面工具
export * as tools from './map/base/location'
export type { CoordinateSystem } from './map/base/location'

// 接口类型
export * from './map/interface'

// errors
export {
  MapError,
  MapConfigError,
  MapNotInitializedError,
  MapLoadError,
  MapLoadTimeoutError,
  MapLocateError,
} from './errors'
export type { MapLocateErrorCode } from './errors'

export type { VendorId } from './types'

declare const __MAP_CORE_VERSION__: string | undefined

export const VERSION: string =
  typeof __MAP_CORE_VERSION__ !== 'undefined' ? __MAP_CORE_VERSION__ : '1.2.1'
