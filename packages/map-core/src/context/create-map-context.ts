/**
 * MapContext：绑定到单一厂商的工厂上下文。
 * 每次调用 createMapContext 会加载（或复用已加载的）厂商 SDK，
 * 返回的工厂类与方法全部通过闭包绑定到该厂商实现，可直接解构使用——同页面可共存多个厂商实例。
 */
import { MapConfigError } from '../errors'
import { loadVendorSdk } from '../loader/load-vendor-sdk'
import { ensureMapCoreStyle } from '../style/inject-style'
import amapVendor from '../map/amap'
import qqmapVendor from '../map/qqmap'
import qqmapglVendor from '../map/qqmapgl'
import googleVendor from '../map/google'
import bmapglVendor from '../map/bmapgl'
import type { CoordinateSystem } from '../map/base/location'
import { setVendorAdcodeResolver } from '../map/base/adcode-resolver'
import { setVendorCoordinateType } from '../map/base/vendor-coord'
import type { SearchServiceOptions } from '../map/base/SearchServiceBasic'
import type {
  IBounds,
  IInfoWindow,
  IInfoWindowAdapter,
  ILngLat,
  IMap,
  IMapAdapter,
  IMarker,
  IMarkerAdapter,
  IOffset,
  IPixel,
  IPolygon,
  IPolygonAdapter,
  IPolyline,
  IPolylineAdapter,
  ISearchService,
  ISize,
} from '../map/interface'
import * as tools from '../map/base/location'
import type { MapCoreConfig } from './config'
import type { VendorId } from '../types'

/** 原生提供 Polygon 适配的厂商集合（四端均已补齐） */
export type PolygonSupportedVendor = VendorId

export interface MapContextBase<V extends VendorId = VendorId> {
  readonly vendor: V
  /** 当前 Context 对外交互使用的坐标系（google 默认 wgs84，amap/qqmap/bmapgl 默认 gcj02，均可自定义覆盖） */
  readonly coordinateType: CoordinateSystem
  readonly Map: new (adapter: IMapAdapter) => IMap
  readonly LngLat: new (lng: number, lat: number) => ILngLat
  readonly Marker: new (adapter: IMarkerAdapter) => IMarker
  readonly InfoWindow: new (adapter: IInfoWindowAdapter) => IInfoWindow
  readonly Polyline: new (adapter: IPolylineAdapter) => IPolyline
  readonly Polygon: new (adapter: IPolygonAdapter) => IPolygon
  readonly Bounds: new (southWest: ILngLat, northEast: ILngLat) => IBounds
  readonly Pixel: new (x: number, y: number) => IPixel
  readonly Size: new (width: number, height: number) => ISize
  readonly Offset: new (width: number, height: number) => IOffset
  /** 创建搜索与逆地理服务（无 this 依赖，可直接解构调用）；默认启用内置 JSAPI Geocoder */
  readonly createSearchService: (options?: SearchServiceOptions) => ISearchService
  /** 坐标转换、全国区县 6 位 adcode 解析与球面几何工具 */
  readonly tools: typeof tools
}

export type MapContext<V extends VendorId = VendorId> = MapContextBase<V>

const VENDOR_CLASSES: Record<VendorId, Record<string, any>> = {
  amap: amapVendor as Record<string, any>,
  qqmap: qqmapVendor as Record<string, any>,
  qqmapgl: qqmapglVendor as Record<string, any>,
  google: googleVendor as Record<string, any>,
  bmapgl: bmapglVendor as Record<string, any>,
}

export async function createMapContext<V extends VendorId = VendorId>(
  config: MapCoreConfig<V>,
): Promise<MapContext<V>> {
  const vendor = config?.vendor as VendorId
  if (!vendor || !VENDOR_CLASSES[vendor]) {
    throw new MapConfigError(
      `unknown vendor "${String(vendor)}"; expected one of: amap | qqmap | qqmapgl | google | bmapgl`,
    )
  }
  if (!config.apiKey || typeof config.apiKey !== 'string') {
    throw new MapConfigError('config.apiKey is required (vendor JSAPI access key)')
  }

  const coordinateType = setVendorCoordinateType(vendor, config.coordinateType)
  const effectiveAdcodeResolver =
    config.adcodeResolver ??
    (typeof config.geocoder === 'object' ? config.geocoder?.adcodeResolver : undefined)
  setVendorAdcodeResolver(vendor, effectiveAdcodeResolver)

  if (config.loader?.nonce) {
    ensureMapCoreStyle(config.loader.nonce)
  }

  await loadVendorSdk(vendor, config.apiKey, {
    url: config.sdkUrl,
    timeoutMs: config.loader?.timeoutMs,
    pollIntervalMs: config.loader?.pollIntervalMs,
    retries: config.loader?.retries,
    nonce: config.loader?.nonce,
    securityJsCode: config.securityJsCode,
    plugins: config.plugins,
    language: config.language,
    region: config.region,
  })

  const classes = VENDOR_CLASSES[vendor]
  const RawMapCtor = classes.Map as new (adapter: IMapAdapter) => IMap
  const BoundMapCtor =
    config.controls !== undefined
      ? (class ContextBoundMap extends RawMapCtor {
          constructor(adapter: IMapAdapter = {}) {
            super({
              ...adapter,
              controls: adapter.controls !== undefined ? adapter.controls : config.controls,
            })
          }
        } as new (adapter: IMapAdapter) => IMap)
      : RawMapCtor
  const SearchServiceCtor = classes.SearchService
  return {
    vendor: vendor as V,
    coordinateType,
    Map: BoundMapCtor,
    LngLat: classes.LngLat,
    Marker: classes.Marker,
    InfoWindow: classes.InfoWindow,
    Polyline: classes.Polyline,
    Polygon: classes.Polygon,
    Bounds: classes.Bounds,
    Pixel: classes.Pixel,
    Size: classes.Size,
    Offset: classes.Offset,
    createSearchService: (options: SearchServiceOptions = {}) =>
      new SearchServiceCtor({
        ...options,
        geocoder: options.geocoder ?? config.geocoder,
        coordinateType: options.coordinateType ?? coordinateType,
      }) as ISearchService,
    tools,
  }
}
