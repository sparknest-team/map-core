/**
 * SearchService 基类：统一关键词搜索防抖与逆地理解析（geocoder）三级策略。
 *
 * geocoder 优先级（全部显式配置才启用，无隐式回退）：
 *   1. geocoder.handler      —— 业务完全接管（推荐：对接自有地理编码服务）
 *   2. geocoder.endpoint     —— 业务网关代理端点（需注入 RequestAdapter）
 *   3. geocoder.vendorDirect —— 厂商 WebService 直连（需厂商 Web 服务 key；
 *                               amap 走 REST GET，qqmap 要求 RequestAdapter.jsonp，
 *                               bmapgl 走 SDK 自带 Geocoder，google 不支持直连）
 * 三者皆未配置时抛 MapConfigError。
 *
 * 所有层级返回的经纬度一律使用调用方原始值，避免厂商坐标系转换带来的偏差。
 */
import type { RequestAdapter } from '../../request/adapter'
import { MapConfigError } from '../../errors'
import type { IGeocoder } from '../interface/ISearchService'
import type { IMap } from '../interface/IMap'
import type { PoiInfo } from './PoiInfo'
import type { SuggestInfo } from './SuggestInfo'
import type { SearchResult } from './SearchResult'
import Basic from './Basic'

export interface GeocoderOptions {
  /** 一级：业务完全接管逆地理解析 */
  handler?: (lng: number, lat: number) => Promise<Partial<IGeocoder>> | Partial<IGeocoder>
  /** 二级：业务网关代理端点（URL 前缀/域名由业务决定，包内不提供默认值） */
  endpoint?: string
  /** endpoint 附加 query 参数（如鉴权参数） */
  endpointParams?: Record<string, unknown>
  /** endpoint 响应映射；默认兼容 `{ data: {...} }` 包装与平铺两种形状 */
  responseMapper?: (body: any) => Partial<IGeocoder>
  /** 三级：厂商 WebService 直连 */
  vendorDirect?: {
    /** 厂商 Web 服务 key（与 JSAPI key 通常不同） */
    key: string
    /** 覆盖直连 URL（默认为厂商官方公开端点） */
    url?: string
  }
}

export interface SearchServiceOptions {
  /** 搜索完成回调（status: 'success' | 'error'） */
  complete?: (result: SearchResult<PoiInfo | SuggestInfo>, status: string) => void
  error?: (result: unknown, status: string) => void
  /** 城市限定（amap/qqmap/bmapgl） */
  location?: string
  autoExtend?: boolean
  /** google（PlacesService 详情）与 bmapgl（LocalSearch）需要 */
  map?: IMap
  request?: RequestAdapter
  geocoder?: GeocoderOptions
  /** 逆地理防抖（ms），默认 200；仅 endpoint/vendorDirect 层生效 */
  geocoderDebounceMs?: number
  /** 关键词搜索防抖（ms），默认 200 */
  searchDebounceMs?: number
}

/** endpoint 响应的默认映射：兼容 axios 风格 `{ data }` 包装与直接返回 body 两种形状。 */
export const DEFAULT_GEOCODER_RESPONSE_MAPPER = (body: any): Partial<IGeocoder> => {
  const d = body?.data ?? body
  return {
    address: d?.address,
    name: d?.poi ?? d?.name,
    adcode: d?.area_code ?? d?.adcode,
    countryCode: d?.country_code ?? d?.countryCode,
    country: d?.country,
    province: d?.province,
    city: d?.city,
  }
}

interface GeocoderWaiter {
  resolve: (value: IGeocoder) => void
  reject: (reason: unknown) => void
}

export default abstract class SearchServiceBasic extends Basic {
  protected keyword = ''
  /** 厂商名，用于错误信息（子类构造器中赋值） */
  protected vendorName = 'unknown'
  protected request?: RequestAdapter
  protected geocoderOptions: GeocoderOptions = {}
  protected geocoderDebounceMs = 200
  protected searchDebounceMs = 200
  protected searchTimer?: ReturnType<typeof setTimeout>
  private geocoderTimer?: ReturnType<typeof setTimeout>
  private geocoderWaiters: GeocoderWaiter[] = []
  private disposed = false

  protected applyCommonOptions(options: SearchServiceOptions): void {
    if (options.request) this.request = options.request
    if (options.geocoder) this.geocoderOptions = options.geocoder
    if (typeof options.geocoderDebounceMs === 'number') this.geocoderDebounceMs = options.geocoderDebounceMs
    if (typeof options.searchDebounceMs === 'number') this.searchDebounceMs = options.searchDebounceMs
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

  /** 厂商直连逆地理钩子；不支持的厂商（google）不实现即视为不可用。 */
  protected runVendorDirectGeocoder?(
    lng: number,
    lat: number,
    config: NonNullable<GeocoderOptions['vendorDirect']>,
  ): Promise<Partial<IGeocoder>>

  public geocoder(lng: number, lat: number): Promise<IGeocoder> {
    if (this.disposed) {
      return Promise.reject(new MapConfigError('SearchService has been destroyed'))
    }
    const opts = this.geocoderOptions
    if (opts.handler) {
      return this.normalizeGeocoderResult(Promise.resolve(opts.handler(lng, lat)), lng, lat)
    }
    if (opts.endpoint) {
      return this.debouncedGeocoder(() => this.runEndpointGeocoder(lng, lat))
    }
    if (opts.vendorDirect?.key) {
      if (!this.runVendorDirectGeocoder) {
        return Promise.reject(
          new MapConfigError(
            `vendor "${this.vendorName}" does not support vendor-direct geocoder; use geocoder.handler or geocoder.endpoint instead`,
          ),
        )
      }
      return this.debouncedGeocoder(() =>
        this.normalizeGeocoderResult(
          this.runVendorDirectGeocoder!(lng, lat, opts.vendorDirect!),
          lng,
          lat,
        ),
      )
    }
    return Promise.reject(
      new MapConfigError(
        'geocoder is not configured: provide one of geocoder.handler / geocoder.endpoint / geocoder.vendorDirect',
      ),
    )
  }

  /**
   * 防抖执行：200ms 内的多次调用合并为最后一次执行，
   * 且所有调用方都会拿到同一结果（修复原实现中间调用 Promise 悬挂的问题）。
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

  protected async runEndpointGeocoder(lng: number, lat: number): Promise<IGeocoder> {
    const opts = this.geocoderOptions
    if (!this.request) {
      throw new MapConfigError(
        'SearchService requires a RequestAdapter (`request`) when geocoder.endpoint is used',
      )
    }
    const mapper = opts.responseMapper ?? DEFAULT_GEOCODER_RESPONSE_MAPPER
    const body = await this.request.get<unknown>(opts.endpoint!, {
      params: {
        location: `${lat},${lng}`,
        output: 'json',
        ...opts.endpointParams,
      },
    })
    return this.normalizeGeocoderResult(Promise.resolve(mapper(body)), lng, lat)
  }

  /** 归一化结果：字段补默认值，经纬度以调用方原始值为准。 */
  protected async normalizeGeocoderResult(
    input: Promise<Partial<IGeocoder>> | Partial<IGeocoder>,
    lng: number,
    lat: number,
  ): Promise<IGeocoder> {
    const data = await input
    return {
      address: data?.address ?? '',
      name: data?.name ?? '',
      adcode: data?.adcode ?? '',
      country: data?.country ?? '',
      countryCode: data?.countryCode,
      province: data?.province ?? '',
      city: data?.city ?? '',
      latitude: lat,
      longitude: lng,
    }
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
