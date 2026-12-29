/**
 * SearchService 基类：统一关键词搜索防抖与逆地理解析（geocoder）双层策略。
 *
 * geocoder 优先级：
 *   1. geocoder.handler —— 业务自定义函数接管（用于对接自有地理编码网关、跨国高精度服务或 WebService 代理，透传 AbortSignal）
 *   2. geocoder.sdk     —— 默认开启（`sdk !== false`），直接调用当前已加载厂商 JSAPI 自带的客户端 `Geocoder`
 *                          （无需额外 WebService Key；若显式设 `sdk: false` 且未提供 `handler`，抛 `MapConfigError`）
 *
 * 所有层级返回的经纬度一律使用调用方原始值，避免厂商坐标系转换带来的偏差。
 */
import { MapConfigError } from '../../errors'
import type { VendorId } from '../../types'
import type { CoordinateSystem } from './location'
import type { GeocoderRequestOptions, IGeocoder } from '../interface/ISearchService'
import type { IMap } from '../interface/IMap'
import type { PoiInfo } from './PoiInfo'
import type { SearchResult } from './SearchResult'
import Basic from './Basic'
import type { AdcodeResolver } from './adcode-resolver'
import { resolveMissingAdcodeIfConfigured, runSdkGeocoder } from './sdk-geocoder'

export interface GeocoderCallContext {
  signal: AbortSignal
}

export type GeocoderHandler = (
  lng: number,
  lat: number,
  context: GeocoderCallContext,
) => Promise<Partial<IGeocoder>> | Partial<IGeocoder>

export interface GeocoderOptions {
  /** 一级（生产首选）：业务完全接管逆地理解析（推荐对接企业自有服务端 GIS 网关，确保 adcode 等全字段实时权威） */
  handler?: GeocoderHandler
  /** 二级：是否启用厂商 JSAPI 内置客户端 Geocoder 兜底，默认 true */
  sdk?: boolean
  /** 可选：当内置 JSAPI（如 qqmap V2 / bmapgl）未返回 6 位 adcode 时，由外部注入的行政区划解析器补齐 */
  adcodeResolver?: AdcodeResolver
}

export interface SearchServiceOptions {
  /** 搜索完成回调（status: 'success' | 'error'） */
  complete?: (result: SearchResult<PoiInfo>, status: string) => void
  error?: (result: unknown, status: string) => void
  /** 城市限定（amap/qqmap/bmapgl） */
  location?: string
  autoExtend?: boolean
  /** google（PlacesService 详情）与 bmapgl（LocalSearch）需要 */
  map?: IMap
  geocoder?: GeocoderOptions | GeocoderHandler
  /** 逆地理防抖（ms），默认 200；仅内置 JSAPI 层生效（设为 0 则不防抖） */
  geocoderDebounceMs?: number
  /** 关键词搜索防抖（ms），默认 200 */
  searchDebounceMs?: number
  /** 对外交互坐标系（内部由 context 自动透传，默认跟随厂商默认坐标系） */
  coordinateType?: CoordinateSystem
}

interface GeocoderWaiter {
  resolve: (value: IGeocoder) => void
  reject: (reason: unknown) => void
}

export default abstract class SearchServiceBasic extends Basic {
  protected keyword = ''
  /** 厂商名（子类构造器中赋值） */
  protected vendorName: VendorId = 'amap'
  protected geocoderOptions: GeocoderOptions = {}
  protected geocoderDebounceMs = 200
  protected searchDebounceMs = 200
  protected coordinateType?: CoordinateSystem
  protected searchTimer?: ReturnType<typeof setTimeout>
  private geocoderTimer?: ReturnType<typeof setTimeout>
  private geocoderWaiters: GeocoderWaiter[] = []
  private disposed = false

  protected applyCommonOptions(options: SearchServiceOptions): void {
    if (typeof options.geocoder === 'function') {
      this.geocoderOptions = { handler: options.geocoder }
    } else if (options.geocoder) {
      this.geocoderOptions = options.geocoder
    }
    if (typeof options.geocoderDebounceMs === 'number') {
      this.geocoderDebounceMs = options.geocoderDebounceMs
    }
    if (typeof options.searchDebounceMs === 'number') {
      this.searchDebounceMs = options.searchDebounceMs
    }
    if (options.coordinateType) {
      this.coordinateType = options.coordinateType
    }
  }

  /** 释放内部定时器；释放后 geocoder/search 调用会直接 reject。 */
  public destroy(): void {
    this.disposed = true
    if (this.searchTimer) clearTimeout(this.searchTimer)
    if (this.geocoderTimer) clearTimeout(this.geocoderTimer)
    this.searchTimer = undefined
    this.geocoderTimer = undefined
    const waiters = this.geocoderWaiters
    this.geocoderWaiters = []
    waiters.forEach((w) =>
      w.reject(new MapConfigError('SearchService has been destroyed')),
    )
  }

  public geocoder(
    lng: number,
    lat: number,
    callOptions?: GeocoderRequestOptions,
  ): Promise<IGeocoder> {
    if (this.disposed) {
      return Promise.reject(new MapConfigError('SearchService has been destroyed'))
    }
    const signal = callOptions?.signal
    if (signal?.aborted) {
      const err =
        typeof DOMException !== 'undefined'
          ? new DOMException('Geocoder request was aborted', 'AbortError')
          : new Error('[map-core] geocoder request was aborted')
      return Promise.reject(err)
    }

    const opts = this.geocoderOptions
    if (opts.handler) {
      const effectiveSignal = signal ?? new AbortController().signal
      return Promise.resolve(opts.handler(lng, lat, { signal: effectiveSignal })).then((res) =>
        resolveMissingAdcodeIfConfigured(res, lng, lat, this.vendorName, opts.adcodeResolver),
      )
    }

    if (opts.sdk !== false) {
      const exec = () =>
        runSdkGeocoder(this.vendorName, lng, lat, {
          signal,
          coordinateType: this.coordinateType,
          adcodeResolver: opts.adcodeResolver,
        })
      if (this.geocoderDebounceMs <= 0 || signal) {
        return exec()
      }
      return this.debouncedGeocoder(exec)
    }

    return Promise.reject(
      new MapConfigError(
        'geocoder is disabled (`geocoder.sdk: false`) and no `geocoder.handler` was provided',
      ),
    )
  }

  /**
   * 防抖执行：默认 200ms 内的多次连续调用合并为最后一次执行，
   * 且所有调用方都会拿到同一结果。
   */
  private debouncedGeocoder(run: () => Promise<IGeocoder>): Promise<IGeocoder> {
    if (this.geocoderTimer) clearTimeout(this.geocoderTimer)
    const promise = new Promise<IGeocoder>((resolve, reject) => {
      this.geocoderWaiters.push({ resolve, reject })
    })
    this.geocoderTimer = setTimeout(async () => {
      this.geocoderTimer = undefined
      const waiters = this.geocoderWaiters
      this.geocoderWaiters = []
      try {
        const result = await run()
        waiters.forEach((w) => w.resolve(result))
      } catch (error) {
        waiters.forEach((w) => w.reject(error))
      }
    }, this.geocoderDebounceMs)
    return promise
  }

  /** 取消未决的防抖搜索定时器（如关键词被清空时防止旧请求回写）。 */
  protected cancelPendingSearch(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer)
      this.searchTimer = undefined
    }
  }

  /** 关键词搜索防抖触发器，子类 search() 复用。 */
  protected scheduleSearch(run: () => void): void {
    if (this.disposed) return
    this.cancelPendingSearch()
    this.searchTimer = setTimeout(() => {
      this.searchTimer = undefined
      if (!this.disposed) run()
    }, this.searchDebounceMs)
  }
}
