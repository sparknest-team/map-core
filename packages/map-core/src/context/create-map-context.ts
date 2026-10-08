/**
 * MapContext：绑定到单一厂商的工厂上下文。
 * 每次调用 createMapContext 会加载（或复用已加载的）厂商 SDK，
 * 返回的工厂类全部基于该厂商实现——同页面可共存多个厂商实例。
 */
import { MapConfigError } from '../errors'
import { loadVendorSdk } from '../loader/load-vendor-sdk'
import amapVendor from '../map/amap'
import qqmapVendor from '../map/qqmap'
import googleVendor from '../map/google'
import bmapglVendor from '../map/bmapgl'
import type { SearchServiceOptions } from '../map/base/SearchServiceBasic'
import type { ISearchService } from '../map/interface/ISearchService'
import type { IMap } from '../map/interface/IMap'
import type { ILngLat } from '../map/interface/ILngLat'
import type { IMarker } from '../map/interface/IMarker'
import type { IInfoWindow } from '../map/interface/IInfoWindow'
import type { IPolyline } from '../map/interface/IPolyline'
import type { IPolygon } from '../map/interface/IPolygon'
import type { IBounds } from '../map/interface/IBounds'
import type { IPixel } from '../map/interface/IPixel'
import type { ISize } from '../map/interface/ISize'
import type { IOffset } from '../map/interface/IOffset'
import * as tools from '../map/base/location'
import type { MapCoreConfig } from './config'
import type { VendorId } from '../types'

export interface MapContext {
  readonly vendor: VendorId
  readonly Map: new (adapter: any) => IMap
  readonly LngLat: new (lng: number, lat: number) => ILngLat
  readonly Marker: new (adapter: any) => IMarker
  readonly InfoWindow: new (adapter: any) => IInfoWindow
  readonly Polyline: new (adapter: any) => IPolyline
  /** qqmap / bmapgl 未提供 Polygon 适配 */
  readonly Polygon?: new (adapter: any) => IPolygon
  readonly Bounds: new (param1: any, param2: any) => IBounds
  readonly Pixel: new (param1: any, param2: any) => IPixel
  readonly Size: new (param1: any, param2: any) => ISize
  readonly Offset: new (param1: any, param2: any) => IOffset
  /** 创建搜索服务；未显式传 request 时复用 context 级配置 */
  createSearchService(options?: SearchServiceOptions): ISearchService
  /** 坐标转换工具（bd09/gcj02/wgs84） */
  readonly tools: typeof tools
}

const VENDOR_CLASSES: Record<VendorId, Record<string, any>> = {
  amap: amapVendor as Record<string, any>,
  qqmap: qqmapVendor as Record<string, any>,
  google: googleVendor as Record<string, any>,
  bmapgl: bmapglVendor as Record<string, any>,
}

export async function createMapContext(config: MapCoreConfig): Promise<MapContext> {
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
  return {
    vendor,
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
}
