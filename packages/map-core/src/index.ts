/**
 * `@sparknest/map-core` v1.3 公共主入口（Vendor-Neutral Core）。
 *
 * 主入口不包含任何厂商驱动代码与控件 DOM/CSS，配合子路径导出实现极致 Tree-Shaking：
 * - `@sparknest/map-core/amap`
 * - `@sparknest/map-core/qqmap`
 * - `@sparknest/map-core/qqmapgl`
 * - `@sparknest/map-core/google`
 * - `@sparknest/map-core/bmapgl`
 * - `@sparknest/map-core/providers`（动态懒加载路由，供运行时切换厂商）
 * - `@sparknest/map-core/controls`（Glass Pill 控件插件，按需注入中立 CSS）
 * - `@sparknest/map-core/geo`（纯几何与坐标转换）
 * - `@sparknest/map-core/adcode`（可插拔 6 位行政区划解析器）
 */

// 顶层工厂
export { createMap, createMapServices } from './core/create-map'
export type { CreateMapOptions, CreateMapServicesOptions } from './core/create-map'

// 无底图独立工具（与 MapInstance 100% 同源）
export { locatePosition } from './core/locator'
export type { StandaloneLocateOptions } from './core/locator'
export { reverseGeocode } from './core/geocoder-pipeline'
export type { StandaloneReverseGeocodeOptions } from './core/geocoder-pipeline'

// 统一纯 JS 球面插值轨迹动画器
export { animateMarker } from './core/animation'
export type {
  MarkerAnimationHandle,
  MarkerAnimationOptions,
  MarkerAnimationProgress,
} from './core/animation'

// 实例级坐标系编解码
export { CoordCodec, DEFAULT_VENDOR_CRS, NATIVE_VENDOR_CRS } from './core/coord-codec'
export type { BuiltinVendorId } from './core/coord-codec'

// 可插拔 adcode 解析器（无全局单例）
export { createAdcodeResolver } from './core/adcode-resolver'
export type {
  AdcodeResolveContext,
  AdcodeResolver,
  MapRegionFieldNames,
  MapRegionOption,
} from './core/adcode-resolver'

// 纯地理与几何计算
export {
  bd09ToGcj02,
  boundsContains,
  boundsEquals,
  computeBearing,
  computeDistance,
  createBounds,
  extendBounds,
  gcj02ToBd09,
  gcj02ToWgs84,
  getBoundsCenter,
  getBoundsFromPoints,
  isValidCoordinateSystem,
  lngLatEquals,
  normalizeBounds,
  normalizeLngLat,
  normalizePoint,
  normalizeSize,
  offsetLngLat,
  transform,
  transformTuple,
  wgs84ToGcj02,
} from './core/geo'
export type {
  Bounds,
  BoundsInput,
  CoordinateSystem,
  LngLat,
  LngLatInput,
  Point,
  PointInput,
  Size,
  SizeInput,
} from './core/geo'

// 错误体系
export { createAbortError, isMapError, MapError } from './core/errors'
export type { MapErrorCode, MapErrorOptions } from './core/errors'

// 事件辅助类型
export { TypedEventEmitter } from './core/events'
export type { EventListenerOptions, OnceOptions, Unsubscribe } from './core/events'

// SDK 状态机
export { getAllSdkStates, getSdkState, onSdkStatusChange, resetSdkState } from './loader/sdk-state'
export type { SdkState, SdkStatus } from './loader/sdk-state'

// 公共核心契约类型
export type {
  CameraOptions,
  CameraState,
  CircleHandle,
  CircleOptions,
  CirclePatch,
  FitBoundsOptions,
  GeocodeOptions,
  GeocodeResult,
  GeocoderConfig,
  GeocoderHandler,
  GeocoderObjectConfig,
  InfoWindowHandle,
  InfoWindowOptions,
  InfoWindowPatch,
  InteractionSource,
  LocateOptions,
  LocateResult,
  Locator,
  LocatorRawPosition,
  MapCapabilities,
  MapClickEvent,
  MapEventMap,
  MapEventName,
  MapFullscreenChangeEvent,
  MapInstance,
  MapLoaderOptions,
  MapMoveEndEvent,
  MapMoveStartEvent,
  MapPlugin,
  MapResizeEvent,
  MapServices,
  MapZoomEndEvent,
  MarkerEventMap,
  MarkerHandle,
  MarkerIcon,
  MarkerLayerHandle,
  MarkerLayerItem,
  MarkerLayerOptions,
  MarkerOptions,
  MarkerPatch,
  OverlayClickEvent,
  OverlayDragEndEvent,
  PoiItem,
  PolygonEventMap,
  PolygonHandle,
  PolygonOptions,
  PolygonPatch,
  PolylineEventMap,
  PolylineHandle,
  PolylineOptions,
  PolylinePatch,
  SearchHandler,
  SearchOptions,
  SearchResponse,
  VendorId,
} from './core/types'

// 开放驱动 SPI（供外部接入 MapLibre / 天地图 / Leaflet / 私有引擎）
export type {
  DriverCircle,
  DriverCircleInit,
  DriverCirclePatch,
  DriverEventCallbacks,
  DriverInfoWindow,
  DriverInfoWindowInit,
  DriverInfoWindowPatch,
  DriverMapInit,
  DriverMarker,
  DriverMarkerCallbacks,
  DriverMarkerInit,
  DriverMarkerLayer,
  DriverMarkerLayerInit,
  DriverMarkerLayerItem,
  DriverMarkerPatch,
  DriverPolygon,
  DriverPolygonInit,
  DriverPolygonPatch,
  DriverPolyline,
  DriverPolylineInit,
  DriverPolylinePatch,
  MapDriver,
  MapInteractionOptions,
  MapProvider,
  NormalizedMarkerIcon,
  RawGeocodeResult,
  ServiceDriver,
} from './driver/types'

// 通用脚本加载器（供自定义第三方 Provider 复用）
export { loadVendorScript } from './loader/script-loader'
export type { VendorScriptDescriptor } from './loader/script-loader'

declare const __MAP_CORE_VERSION__: string | undefined

export const VERSION: string =
  typeof __MAP_CORE_VERSION__ !== 'undefined' ? __MAP_CORE_VERSION__ : '1.3.1'
