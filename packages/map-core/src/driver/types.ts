/**
 * 极薄厂商驱动 SPI（Driver Service Provider Interface）。
 *
 * 契约铁律：
 * - 所有 Driver 一律只在自身 `nativeCrs` 下工作；坐标双向转换由 Core 层的 `CoordCodec` 统一完成；
 * - Driver 不管理 UI 控件、不管理 ResizeObserver、不管理覆盖物总注册表、不维护全局 CRS/adcode 单例；
 * - 外部团队实现 `MapProvider` 接口即可零侵入接入 MapLibre / 天地图 / Leaflet 或私有引擎。
 */
import type {
  Bounds,
  CoordinateSystem,
  LngLat,
  Point,
  Size,
} from '../core/geo'
import type {
  CameraOptions,
  CameraState,
  CirclePatch,
  FitBoundsOptions,
  GeocodeOptions,
  GeocodeResult,
  InfoWindowPatch,
  MapCapabilities,
  MarkerLayerItem,
  MarkerPatch,
  OverlayClickEvent,
  OverlayDragEndEvent,
  PoiItem,
  PolygonPatch,
  PolylinePatch,
  SearchOptions,
  SearchResponse,
  VendorId,
} from '../core/types'

export type NormalizedMarkerIcon =
  | string
  | {
      readonly url: string
      readonly size?: Size
      readonly anchor?: Point
      readonly origin?: Point
    }

export interface DriverMapInit {
  readonly center: LngLat
  readonly zoom: number
  readonly pitch?: number
  readonly rotation?: number
  readonly mapStyle?: string | unknown[]
  readonly dragEnable: boolean
  readonly zoomEnable: boolean
  readonly scrollWheelZoom: boolean
  readonly doubleClickZoom: boolean
  readonly keyboardEnable: boolean
}

export interface DriverEventCallbacks {
  onTilesLoaded: () => void
  onClick: (payload: {
    readonly location: LngLat
    readonly pixel?: Point
    readonly originalEvent?: unknown
  }) => void
  onMoveStart: (center: LngLat) => void
  onMoveEnd: (center: LngLat, zoom: number) => void
  onZoomEnd: (zoom: number, center: LngLat) => void
}

export interface DriverMarkerInit {
  readonly position: LngLat
  readonly icon?: NormalizedMarkerIcon
  readonly label?: string
  readonly element?: HTMLElement
  readonly offset?: Point
  readonly zIndex?: number
  readonly angle?: number
  readonly draggable?: boolean
  readonly visible: boolean
}

export interface DriverMarkerPatch {
  readonly position?: LngLat
  readonly icon?: NormalizedMarkerIcon
  readonly label?: string
  readonly element?: HTMLElement
  readonly offset?: Point
  readonly zIndex?: number
  readonly angle?: number
  readonly draggable?: boolean
  readonly visible?: boolean
}

export interface DriverMarkerCallbacks {
  onClick: (payload: Omit<OverlayClickEvent, 'lng' | 'lat'>) => void
  onDragEnd: (payload: Omit<OverlayDragEndEvent, 'lng' | 'lat'>) => void
}

export interface DriverMarker {
  update(patch: DriverMarkerPatch): void
  remove(): void
  getNativeInstance(): unknown
}

export interface DriverMarkerLayerInit {
  readonly items: readonly DriverMarkerLayerItem[]
  readonly zIndex: number
  readonly visible: boolean
  readonly onClick: (id: string, payload: Omit<OverlayClickEvent, 'lng' | 'lat'>) => void
}

export interface DriverMarkerLayerItem {
  readonly id: string
  readonly position: LngLat
  readonly icon?: NormalizedMarkerIcon
  readonly offset?: Point
  readonly angle?: number
  readonly zIndex?: number
}

export interface DriverMarkerLayer {
  setItems(items: readonly DriverMarkerLayerItem[]): void
  setVisible(visible: boolean): void
  remove(): void
  getNativeInstance(): unknown
}

export interface DriverPolylineInit {
  readonly path: readonly LngLat[]
  readonly strokeColor: string
  readonly strokeWeight: number
  readonly strokeOpacity: number
  readonly strokeStyle: 'solid' | 'dash'
  readonly visible: boolean
}

export interface DriverPolylinePatch extends Omit<PolylinePatch, 'path'> {
  readonly path?: readonly LngLat[]
}

export interface DriverPolyline {
  update(patch: DriverPolylinePatch): void
  onClick(cb: (payload: Omit<OverlayClickEvent, 'lng' | 'lat'>) => void): () => void
  remove(): void
  getNativeInstance(): unknown
}

export interface DriverPolygonInit {
  readonly path: readonly LngLat[]
  readonly strokeColor: string
  readonly strokeWeight: number
  readonly strokeOpacity: number
  readonly strokeStyle: 'solid' | 'dash'
  readonly fillColor: string
  readonly fillOpacity: number
  readonly visible: boolean
}

export interface DriverPolygonPatch extends Omit<PolygonPatch, 'path'> {
  readonly path?: readonly LngLat[]
}

export interface DriverPolygon {
  update(patch: DriverPolygonPatch): void
  onClick(cb: (payload: Omit<OverlayClickEvent, 'lng' | 'lat'>) => void): () => void
  remove(): void
  getNativeInstance(): unknown
}

export interface DriverCircleInit {
  readonly center: LngLat
  readonly radius: number
  readonly strokeColor: string
  readonly strokeWeight: number
  readonly strokeOpacity: number
  readonly strokeStyle: 'solid' | 'dash'
  readonly fillColor: string
  readonly fillOpacity: number
  readonly visible: boolean
}

export interface DriverCirclePatch extends Omit<CirclePatch, 'center'> {
  readonly center?: LngLat
}

export interface DriverCircle {
  update(patch: DriverCirclePatch): void
  remove(): void
  getNativeInstance(): unknown
}

export interface DriverInfoWindowInit {
  readonly position: LngLat
  readonly content: string | HTMLElement
  readonly offset?: Point
  readonly autoPan: boolean
  readonly open: boolean
}

export interface DriverInfoWindowPatch extends Omit<InfoWindowPatch, 'position' | 'offset'> {
  readonly position?: LngLat
  readonly offset?: Point
}

export interface DriverInfoWindow {
  open(): void
  close(): void
  update(patch: DriverInfoWindowPatch): void
  remove(): void
  getNativeInstance(): unknown
}

export interface MapInteractionOptions {
  dragEnable?: boolean
  zoomEnable?: boolean
  scrollWheelZoom?: boolean
  doubleClickZoom?: boolean
  keyboardEnable?: boolean
}

export interface MapDriver {
  bindEvents(callbacks: DriverEventCallbacks): () => void
  getCamera(): CameraState
  setCamera(options: Omit<CameraOptions, 'center'> & { center?: LngLat }): void
  getBounds(): Bounds
  fitBounds(bounds: Bounds, options: FitBoundsOptions): void
  resize(): void
  project(lngLat: LngLat): Point
  unproject(point: Point): LngLat
  setInteraction(options: MapInteractionOptions): void
  createMarker(init: DriverMarkerInit, callbacks: DriverMarkerCallbacks): DriverMarker
  createMarkerLayer?(init: DriverMarkerLayerInit): DriverMarkerLayer
  createPolyline(init: DriverPolylineInit): DriverPolyline
  createPolygon(init: DriverPolygonInit): DriverPolygon
  createCircle(init: DriverCircleInit): DriverCircle
  createInfoWindow(init: DriverInfoWindowInit): DriverInfoWindow
  destroy(): void
  getNativeInstance(): unknown
}

export interface RawGeocodeResult extends Partial<GeocodeResult> {
  /** 仅用于内部 adcode 补齐，normalize 后仍保留在对外 `district` 字段 */
  readonly district?: string
}

export interface ServiceDriver {
  search?(keyword: string, options: SearchOptions & { signal: AbortSignal }): Promise<SearchResponse>
  resolvePoiDetail?(poi: PoiItem, options: { signal: AbortSignal }): Promise<PoiItem>
  reverseGeocode?(nativePos: LngLat, options: GeocodeOptions & { signal: AbortSignal }): Promise<RawGeocodeResult>
  destroy?(): void
}

export interface MapProvider {
  readonly vendor: VendorId
  readonly nativeCrs: CoordinateSystem
  readonly defaultCrs: CoordinateSystem
  readonly capabilities: MapCapabilities
  load(signal?: AbortSignal): Promise<void>
  createMapDriver(container: HTMLElement, init: DriverMapInit): MapDriver
  createServiceDriver?(mapDriver?: MapDriver): ServiceDriver
}

export type { MarkerLayerItem, MarkerPatch }
