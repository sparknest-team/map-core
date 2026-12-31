import type { MapLocateError } from '../../errors'
import type { IBase } from './IBase'
import type { IBounds } from './IBounds'
import type {
  MapControlsConfig,
  MapFullscreenChangeEvent,
  MapLocateEvent,
  MapLocateRequestOptions,
  MapMoveEndEvent,
  MapZoomEndEvent,
} from './IControls'
import type { ILngLat } from './ILngLat'
import type { IPixel } from './IPixel'
import type { GeocoderRequestOptions, IGeocoder } from './ISearchService'

/**
 * 统一的地图 / 覆盖物点击事件载荷。
 * 屏蔽各厂商原生属性名差异（AMap `e.lnglat` / QQ&Google `e.latLng` / BMapGL `e.latlng`）与反序构造差异，
 * 始终保证 `lng` 为经度、`lat` 为纬度。
 */
export interface MapClickEvent {
  /** 统一坐标包装实例（getLng() 经度，getLat() 纬度） */
  lngLat: ILngLat
  /** 直接可用的经度数值 */
  lng: number
  /** 直接可用的纬度数值 */
  lat: number
  /** 屏幕像素坐标（若厂商原生事件提供） */
  pixel?: IPixel
  /** 兼容历史 Marker 点击载荷字段名（与 lngLat 指向同一 ILngLat 实例） */
  latLng: ILngLat
  /** 厂商原始事件对象透传 */
  originalEvent?: any
}

export interface MapEventMap {
  click: MapClickEvent
  moveEnd: MapMoveEndEvent
  zoomEnd: MapZoomEndEvent
  tilesLoaded: void
  locate: MapLocateEvent
  locateError: MapLocateError
  fullscreenChange: MapFullscreenChangeEvent
}

export type MapEventName = keyof MapEventMap

export interface IMap extends IBase {
  getDistance(lngLat1: ILngLat, lngLat2: ILngLat): number

  on<K extends MapEventName>(
    event: K,
    callback: (payload: MapEventMap[K]) => void,
    context?: any,
  ): void
  on(event: string, callback: (e?: any) => void, context?: any): void

  off<K extends MapEventName>(
    event: K,
    callback: (payload: MapEventMap[K]) => void,
    context?: any,
  ): void
  off(event: string, callback: (e?: any) => void, context?: any): void

  setControls(controls: boolean | MapControlsConfig): void

  getControls(): MapControlsConfig

  locate(options?: MapLocateRequestOptions): Promise<MapLocateEvent>

  setFullscreen(fullscreen: boolean): Promise<void>

  isFullscreen(): boolean

  clearMap(): void

  destroy(): void

  clearInfoWindow(): void

  getZoom(): number

  setZoom(level: number): void

  setCenter(lngLat: ILngLat): void

  getCenter(): ILngLat

  getContainer(): HTMLElement

  getBounds(): IBounds

  setBounds(bounds: IBounds): void

  getBoundsFromPoints(points: Array<[number, number]>): {
    northEast: ILngLat
    southWest: ILngLat
  }

  geocoder(lngLat: ILngLat, options?: GeocoderRequestOptions): Promise<IGeocoder>

  fromPixelToLngLat(pixel: IPixel): ILngLat

  fromLngLatToPixel(lngLat: ILngLat): IPixel
}
