import type { AdcodeResolver } from './adcode-resolver'
import type { BuiltinVendorId } from './coord-codec'
import type { MapError } from './errors'
import type { EventListenerOptions, OnceOptions, Unsubscribe } from './events'
import type {
  Bounds,
  BoundsInput,
  CoordinateSystem,
  LngLat,
  LngLatInput,
  Point,
  PointInput,
  SizeInput,
} from './geo'

/** 支持的厂商标识（开放式联合：内置 5 家提供完整自动补全，外部也可注册自定义驱动） */
export type VendorId = BuiltinVendorId | (string & {})

export type InteractionSource = 'user' | 'programmatic'

export interface MapCapabilities {
  readonly pitch: boolean
  readonly rotation: boolean
  readonly nativeAdcode: boolean
  readonly domMarker: boolean
  readonly batchMarkerLayer: boolean
  readonly vectorCircle: boolean
}

export interface MapLoaderOptions {
  /** 单次尝试的就绪探测超时（ms），默认 15000 */
  timeoutMs?: number
  /** 就绪探测间隔（ms），默认 200 */
  pollIntervalMs?: number
  /** script 加载失败最大重试次数（指数退避 500ms×2^n），默认 3 */
  retries?: number
  /** CSP nonce；缺省回退页面已有 script[nonce] */
  nonce?: string
}

export interface CameraState {
  readonly center: LngLat
  readonly zoom: number
  readonly pitch: number
  readonly rotation: number
}

export interface CameraOptions {
  center?: LngLatInput
  zoom?: number
  pitch?: number
  rotation?: number
  /** 是否启用平滑动画，默认 false */
  animate?: boolean
  durationMs?: number
}

export interface FitBoundsOptions {
  /** 四周留白（px）：单数值或 [top, right, bottom, left] */
  padding?: number | readonly [top: number, right: number, bottom: number, left: number]
  maxZoom?: number
  animate?: boolean
}

export interface LocateOptions {
  signal?: AbortSignal
  timeoutMs?: number
  enableHighAccuracy?: boolean
  maximumAge?: number
}

export interface LocatorRawPosition {
  readonly lng: number
  readonly lat: number
  readonly accuracy?: number
  /** 定位源返回坐标的坐标系（默认 `'wgs84'`；微信 JS-SDK / 小程序 / App 桥可直接返回 `'gcj02'`） */
  readonly coordinateType?: CoordinateSystem
}

/** 可插拔定位器（用于接入微信 JS-SDK、小程序 WebView 或混合 App 原生定位桥） */
export type Locator = (options: LocateOptions) => Promise<LocatorRawPosition>

export interface LocateResult {
  readonly location: LngLat
  readonly lng: number
  readonly lat: number
  readonly coordinateType: CoordinateSystem
  readonly accuracy?: number
}

export interface MapClickEvent {
  readonly location: LngLat
  readonly lng: number
  readonly lat: number
  readonly pixel?: Point
  readonly originalEvent?: unknown
}

export interface OverlayClickEvent {
  readonly location: LngLat
  readonly lng: number
  readonly lat: number
  readonly pixel?: Point
  readonly originalEvent?: unknown
}

export interface OverlayDragEndEvent {
  readonly location: LngLat
  readonly lng: number
  readonly lat: number
  readonly originalEvent?: unknown
}

export interface MapMoveStartEvent {
  readonly center: LngLat
  readonly source: InteractionSource
}

export interface MapMoveEndEvent {
  readonly center: LngLat
  readonly zoom: number
  readonly source: InteractionSource
}

export interface MapZoomEndEvent {
  readonly zoom: number
  readonly center: LngLat
  readonly source: InteractionSource
}

export interface MapResizeEvent {
  readonly width: number
  readonly height: number
}

export interface MapFullscreenChangeEvent {
  readonly fullscreen: boolean
}

export interface MapEventMap {
  ready: void
  tilesLoaded: void
  click: MapClickEvent
  moveStart: MapMoveStartEvent
  moveEnd: MapMoveEndEvent
  zoomEnd: MapZoomEndEvent
  resize: MapResizeEvent
  locate: LocateResult
  locateError: MapError
  fullscreenChange: MapFullscreenChangeEvent
  destroy: void
}

export type MapEventName = keyof MapEventMap

export type MarkerIcon =
  | string
  | {
      url: string
      size?: SizeInput
      anchor?: PointInput
      origin?: PointInput
    }

export interface MarkerOptions {
  position: LngLatInput
  icon?: MarkerIcon
  /** 纯文本标签（与 `element` 自定义 DOM 语义严格分离） */
  label?: string
  /** 自定义 HTML 元素（支持无 XSS 直接挂载 Vue / React Teleport / Portal 容器） */
  element?: HTMLElement
  offset?: PointInput
  zIndex?: number
  angle?: number
  draggable?: boolean
  visible?: boolean
  onClick?: (event: OverlayClickEvent) => void
}

export type MarkerPatch = Partial<Omit<MarkerOptions, 'onClick'>>

export interface MarkerEventMap {
  click: OverlayClickEvent
  dragEnd: OverlayDragEndEvent
}

export interface MarkerHandle {
  getPosition(): LngLat
  isVisible(): boolean
  update(patch: MarkerPatch): void
  on<K extends keyof MarkerEventMap>(
    event: K,
    listener: (payload: MarkerEventMap[K]) => void,
    options?: EventListenerOptions,
  ): Unsubscribe
  off<K extends keyof MarkerEventMap>(
    event: K,
    listener: (payload: MarkerEventMap[K]) => void,
  ): void
  once<K extends keyof MarkerEventMap>(
    event: K,
    options?: OnceOptions,
  ): Promise<MarkerEventMap[K]>
  remove(): void
  getNativeInstance<T = unknown>(): T
}

export interface MarkerLayerItem {
  readonly id: string
  readonly position: LngLatInput
  readonly icon?: MarkerIcon
  readonly offset?: PointInput
  readonly angle?: number
  readonly zIndex?: number
  readonly data?: unknown
}

export interface MarkerLayerOptions {
  items?: readonly MarkerLayerItem[]
  zIndex?: number
  visible?: boolean
  onClick?: (item: MarkerLayerItem, event: OverlayClickEvent) => void
}

export interface MarkerLayerHandle {
  setItems(items: readonly MarkerLayerItem[]): void
  getItems(): readonly MarkerLayerItem[]
  setVisible(visible: boolean): void
  remove(): void
  getNativeInstance<T = unknown>(): T
}

export interface PolylineOptions {
  path: readonly LngLatInput[]
  strokeColor?: string
  strokeWeight?: number
  strokeOpacity?: number
  strokeStyle?: 'solid' | 'dash'
  visible?: boolean
  onClick?: (event: OverlayClickEvent) => void
}

export type PolylinePatch = Partial<Omit<PolylineOptions, 'onClick'>>

export interface PolylineEventMap {
  click: OverlayClickEvent
}

export interface PolylineHandle {
  getPath(): readonly LngLat[]
  getBounds(): Bounds
  isVisible(): boolean
  update(patch: PolylinePatch): void
  on<K extends keyof PolylineEventMap>(
    event: K,
    listener: (payload: PolylineEventMap[K]) => void,
    options?: EventListenerOptions,
  ): Unsubscribe
  off<K extends keyof PolylineEventMap>(
    event: K,
    listener: (payload: PolylineEventMap[K]) => void,
  ): void
  once<K extends keyof PolylineEventMap>(
    event: K,
    options?: OnceOptions,
  ): Promise<PolylineEventMap[K]>
  remove(): void
  getNativeInstance<T = unknown>(): T
}

export interface PolygonOptions {
  path: readonly LngLatInput[]
  strokeColor?: string
  strokeWeight?: number
  strokeOpacity?: number
  strokeStyle?: 'solid' | 'dash'
  fillColor?: string
  fillOpacity?: number
  visible?: boolean
  onClick?: (event: OverlayClickEvent) => void
}

export type PolygonPatch = Partial<Omit<PolygonOptions, 'onClick'>>

export interface PolygonEventMap {
  click: OverlayClickEvent
}

export interface PolygonHandle {
  getPath(): readonly LngLat[]
  getBounds(): Bounds
  isVisible(): boolean
  update(patch: PolygonPatch): void
  on<K extends keyof PolygonEventMap>(
    event: K,
    listener: (payload: PolygonEventMap[K]) => void,
    options?: EventListenerOptions,
  ): Unsubscribe
  off<K extends keyof PolygonEventMap>(
    event: K,
    listener: (payload: PolygonEventMap[K]) => void,
  ): void
  once<K extends keyof PolygonEventMap>(
    event: K,
    options?: OnceOptions,
  ): Promise<PolygonEventMap[K]>
  remove(): void
  getNativeInstance<T = unknown>(): T
}

export interface CircleOptions {
  center: LngLatInput
  /** 半径（米） */
  radius: number
  strokeColor?: string
  strokeWeight?: number
  strokeOpacity?: number
  strokeStyle?: 'solid' | 'dash'
  fillColor?: string
  fillOpacity?: number
  visible?: boolean
}

export type CirclePatch = Partial<CircleOptions>

export interface CircleHandle {
  getCenter(): LngLat
  getRadius(): number
  getBounds(): Bounds
  isVisible(): boolean
  update(patch: CirclePatch): void
  remove(): void
  getNativeInstance<T = unknown>(): T
}

export interface InfoWindowOptions {
  position: LngLatInput
  content: string | HTMLElement
  offset?: PointInput
  autoPan?: boolean
  /** 构造后是否立即打开，默认 true */
  open?: boolean
}

export type InfoWindowPatch = Partial<Omit<InfoWindowOptions, 'open'>>

export interface InfoWindowHandle {
  open(): void
  close(): void
  isOpen(): boolean
  getPosition(): LngLat
  getContent(): string | HTMLElement
  update(patch: InfoWindowPatch): void
  remove(): void
  getNativeInstance<T = unknown>(): T
}

export interface PoiItem {
  readonly id?: string
  readonly name: string
  readonly address: string
  readonly location?: LngLat
  readonly province?: string
  readonly city?: string
  readonly district?: string
  readonly adcode?: string
  readonly country?: string
  readonly countryCode?: string
  /** 为 true 表示处于预测阶段（如 Google Places New），需调用 `resolvePoiDetail(item)` 获取精确坐标与地址组件 */
  readonly needsDetail?: boolean
  readonly raw?: unknown
}

export interface SearchOptions {
  city?: string
  cityLimit?: boolean
  /** 页码，从 1 开始 */
  page?: number
  pageSize?: number
  /** Google Places (New) 区域过滤（ISO-3166-1 alpha-2，如 'CN' / 'US'） */
  region?: string
  signal?: AbortSignal
}

export interface SearchResponse {
  readonly items: readonly PoiItem[]
  readonly total?: number
  readonly page: number
  readonly pageSize: number
  readonly hasMore?: boolean
}

export type SearchHandler = (
  keyword: string,
  options: SearchOptions & { signal: AbortSignal },
) => Promise<SearchResponse | readonly PoiItem[]> | SearchResponse | readonly PoiItem[]

export interface GeocodeResult {
  readonly address: string
  readonly name: string
  readonly location: LngLat
  readonly country: string
  readonly countryCode?: string
  readonly province: string
  readonly city: string
  readonly district: string
  readonly adcode: string
}

export interface GeocodeOptions {
  signal?: AbortSignal
}

export type GeocoderHandler = (
  position: LngLat,
  context: { signal: AbortSignal; vendor: string },
) => Promise<Partial<GeocodeResult>> | Partial<GeocodeResult>

export interface GeocoderObjectConfig {
  handler?: GeocoderHandler
  /** 是否启用厂商 JSAPI 内置客户端 Geocoder 兜底，默认 true */
  sdk?: boolean
  /** 实例级 6 位 adcode 解析补齐器 */
  adcodeResolver?: AdcodeResolver
}

export type GeocoderConfig = GeocoderHandler | GeocoderObjectConfig

export interface MapPlugin {
  readonly name: string
  setup(map: MapInstance): void | (() => void)
}

export interface MapServices {
  readonly vendor: VendorId
  readonly coordinateType: CoordinateSystem
  readonly capabilities: MapCapabilities
  search(keyword: string, options?: SearchOptions): Promise<SearchResponse>
  resolvePoiDetail(poi: PoiItem, options?: GeocodeOptions): Promise<PoiItem>
  reverseGeocode(position: LngLatInput, options?: GeocodeOptions): Promise<GeocodeResult>
  destroy(): void
}

export interface MapInstance extends MapServices {
  readonly container: HTMLElement
  // 相机与视口
  getCamera(): CameraState
  setCamera(options: CameraOptions): void
  getBounds(): Bounds
  fitBounds(bounds: BoundsInput, options?: FitBoundsOptions): void
  resize(): void
  project(lngLat: LngLatInput): Point
  unproject(point: PointInput): LngLat
  // 交互控制
  setInteraction(options: {
    dragEnable?: boolean
    zoomEnable?: boolean
    scrollWheelZoom?: boolean
    doubleClickZoom?: boolean
    keyboardEnable?: boolean
  }): void
  // 事件
  on<K extends MapEventName>(
    event: K,
    listener: (payload: MapEventMap[K]) => void,
    options?: EventListenerOptions,
  ): Unsubscribe
  off<K extends MapEventName>(
    event: K,
    listener: (payload: MapEventMap[K]) => void,
  ): void
  once<K extends MapEventName>(
    event: K,
    options?: OnceOptions,
  ): Promise<MapEventMap[K]>
  // 定位与全屏
  locate(options?: LocateOptions): Promise<LocateResult>
  setFullscreen(fullscreen: boolean): Promise<void>
  isFullscreen(): boolean
  // 覆盖物
  addMarker(options: MarkerOptions): MarkerHandle
  addMarkerLayer(options?: MarkerLayerOptions): MarkerLayerHandle
  addPolyline(options: PolylineOptions): PolylineHandle
  addPolygon(options: PolygonOptions): PolygonHandle
  addCircle(options: CircleOptions): CircleHandle
  addInfoWindow(options: InfoWindowOptions): InfoWindowHandle
  clearInfoWindows(): void
  clearOverlays(): void
  // 插件与逃生口
  use(plugin: MapPlugin): () => void
  getNativeInstance<T = unknown>(): T
}
