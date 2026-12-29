/**
 * MapContext：绑定到单一厂商的工厂上下文。
 * 每次调用 createMapContext 会加载（或复用已加载的）厂商 SDK，
 * 返回的工厂类与方法全部通过闭包绑定到该厂商实现，可直接解构使用——同页面可共存多个厂商实例。
 */
import { MapConfigError } from '../errors'
import { loadVendorSdk } from '../loader/load-vendor-sdk'
import amapVendor from '../map/amap'
import qqmapVendor from '../map/qqmap'
import googleVendor from '../map/google'
import bmapglVendor from '../map/bmapgl'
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

/** 原生提供 Polygon 适配的厂商集合 */
export type PolygonSupportedVendor = 'amap' | 'google'

export type PolygonContextField<V extends VendorId> = [V] extends [PolygonSupportedVendor]
  ? { readonly Polygon: new (adapter: IPolygonAdapter) => IPolygon }
  : [V] extends [Exclude<VendorId, PolygonSupportedVendor>]
    ? { readonly Polygon?: undefined }
    : { readonly Polygon?: new (adapter: IPolygonAdapter) => IPolygon }

export interface MapContextBase<V extends VendorId = VendorId> {
  readonly vendor: V
  readonly Map: new (adapter: IMapAdapter) => IMap
  readonly LngLat: new (lng: number, lat: number) => ILngLat
  readonly Marker: new (adapter: IMarkerAdapter) => IMarker
  readonly InfoWindow: new (adapter: IInfoWindowAdapter) => IInfoWindow
  readonly Polyline: new (adapter: IPolylineAdapter) => IPolyline
  readonly Bounds: new (southWest: ILngLat, northEast: ILngLat) => IBounds
  readonly Pixel: new (x: number, y: number) => IPixel
  readonly Size: new (width: number, height: number) => ISize
  readonly Offset: new (width: number, height: number) => IOffset
  /** 创建搜索服务（无 this 依赖，可直接解构调用）；未显式传 request 时复用 context 级配置 */
  readonly createSearchService: (options?: SearchServiceOptions) => ISearchService
  /** 坐标转换工具（bd09/gcj02/wgs84） */
  readonly tools: typeof tools
}

export type MapContext<V extends VendorId = VendorId> = MapContextBase<V> & PolygonContextField<V>

const VENDOR_CLASSES: Record<VendorId, Record<string, any>> = {
  amap: amapVendor as Record<string, any>,
  qqmap: qqmapVendor as Record<string, any>,
  google: googleVendor as Record<string, any>,
  bmapgl: bmapglVendor as Record<string, any>,
}

export async function createMapContext<V extends VendorId = VendorId>(
  config: MapCoreConfig<V>,
): Promise<MapContext<V>> {
  const vendor = config?.vendor as VendorId
  if (!vendor || !VENDOR_CLASSES[vendor]) {
    throw new MapConfigError(
      `unknown vendor "${String(vendor)}"; expected one of: amap | qqmap | google | bmapgl`,
    )
  }
  if (!config.key || typeof config.key !== 'string') {
    throw new MapConfigError('config.key is required (vendor JSAPI access key)')
  }

  await loadVendorSdk(vendor, config.key, {
    url: config.sdkUrl,
    timeoutMs: config.loader?.timeoutMs,
    pollIntervalMs: config.loader?.pollIntervalMs,
    securityJsCode: config.securityJsCode,
    plugins: config.plugins,
  })

  const classes = VENDOR_CLASSES[vendor]
  const SearchServiceCtor = classes.SearchService
  const ctx: MapContextBase<V> & { Polygon?: new (adapter: IPolygonAdapter) => IPolygon } = {
    vendor: vendor as V,
    Map: classes.Map,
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
        request: options.request ?? config.request,
      }) as ISearchService,
    tools,
  }
  return ctx as MapContext<V>
}
