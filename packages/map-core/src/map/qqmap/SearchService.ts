/**
 * 腾讯地图搜索服务：
 * - 关键词建议：qq.maps.SearchService（complete 回调，含 CITY_LIST 城市列表自动收敛）；
 * - 逆地理解析：由基类 SearchServiceBasic 统一调度（handler → qq.maps.Geocoder 内置 JSAPI）。
 */
import type { ISearchService, SearchCompleteCallback } from '../interface/ISearchService'
import type { SearchServiceOptions } from '../base/SearchServiceBasic'
import SearchServiceBasic from '../base/SearchServiceBasic'
import { PoiInfo } from '../base/PoiInfo'
import { SearchResult } from '../base/SearchResult'
import { fromVendorNativeCoords } from '../base/vendor-coord'
import { getVendorNamespace } from '../vendor-ns'

export default class SearchService extends SearchServiceBasic implements ISearchService {
  private defaultComplete?: SearchCompleteCallback
  private activeComplete?: SearchCompleteCallback
  private activeError?: (result: unknown, status: string) => void
  private searchWatchdog?: ReturnType<typeof setTimeout>
  private requestSeq = 0

  constructor(options: SearchServiceOptions = {}) {
    super()
    this.vendorName = 'qqmap'
    this.applyCommonOptions(options)
    this.defaultComplete = options.complete
    this.activeComplete = options.complete
    this.activeError = options.error
    const SearchCtor = getVendorNamespace('qqmap').SearchService
    if (SearchCtor) {
      const params: Record<string, unknown> = {
        complete: this.completeProxy((res, status) => this.activeComplete?.(res, status)),
        error: this.errorProxy((err, status) => {
          if (this.activeError) {
            this.activeError(err, status)
          } else {
            const empty = new SearchResult<PoiInfo>()
            empty.type = 'poi'
            empty.list = []
            this.activeComplete?.(empty, status)
          }
        }),
      }
      if (options.location) params.location = options.location
      if (typeof options.autoExtend === 'boolean') params.autoExtend = options.autoExtend
      this.self = new SearchCtor(params)
    }
  }

  private clearWatchdog(): void {
    if (this.searchWatchdog !== undefined) {
      clearTimeout(this.searchWatchdog)
      this.searchWatchdog = undefined
    }
  }

  public completeProxy = (
    fun: (result: SearchResult<PoiInfo>, status: string) => void,
  ) => {
    return (results: any) => {
      this.clearWatchdog()
      const resultList = new SearchResult<PoiInfo>()
      resultList.list = []
      if (results?.type === 'CITY_LIST') {
        // 关键词命中城市列表：收敛到第一个城市后重新搜索
        resultList.type = 'CITY_LIST'
        ;(this.self as any).setLocation(results.detail?.cities?.[0]?.cityName)
        ;(this.self as any).search(this.keyword)
        return
      }
      resultList.type = 'poi'
      const poiList = results?.detail?.pois ?? []
      for (const poi of poiList) {
        const poiInfo = new PoiInfo()
        poiInfo.type = 'poi'
        poiInfo.name = poi.name
        poiInfo.address = poi.address || poi.name
        const rawLat = typeof poi.latLng?.getLat === 'function' ? poi.latLng.getLat() : poi.latLng?.lat
        const rawLng = typeof poi.latLng?.getLng === 'function' ? poi.latLng.getLng() : poi.latLng?.lng
        if (typeof rawLng === 'number' && typeof rawLat === 'number') {
          const [lng, lat] = fromVendorNativeCoords('qqmap', rawLng, rawLat, this.coordinateType)
          poiInfo.longitude = lng
          poiInfo.latitude = lat
        }
        resultList.list.push(poiInfo)
      }
      fun(resultList, 'success')
    }
  }

  public errorProxy = (
    fun: (result: unknown, status: string) => void,
  ) => {
    return (results: unknown) => {
      this.clearWatchdog()
      fun(results, 'error')
    }
  }

  public search(keyword: string, complete?: SearchCompleteCallback): void {
    this.keyword = keyword
    this.clearWatchdog()
    const seq = ++this.requestSeq
    if (!keyword) {
      this.cancelPendingSearch()
      return
    }
    this.activeComplete = complete ?? this.defaultComplete
    this.scheduleSearch(() => {
      if (seq !== this.requestSeq || !this.self) return
      // 腾讯 2D jsapi_v2 在 Key 配额/权限异常返回无 detail JSONP 时内部可能直接抛错而不触发 error 回调，此处兜底防假死
      this.searchWatchdog = setTimeout(() => {
        if (seq !== this.requestSeq) return
        this.searchWatchdog = undefined
        const err = new Error('[map-core] qqmap SearchService request timed out or failed')
        if (this.activeError) {
          this.activeError(err, 'error')
        } else {
          const empty = new SearchResult<PoiInfo>()
          empty.type = 'poi'
          empty.list = []
          this.activeComplete?.(empty, 'error')
        }
      }, 6000)
      ;(this.self as any).search(keyword)
    })
  }

  public override destroy(): void {
    this.requestSeq++
    this.clearWatchdog()
    super.destroy()
  }

  public setPageSize(pageSize: number): void {
    ;(this.self as any)?.setPageCapacity?.(pageSize)
  }

  public setPageNumber(pageNumber: number): void {
    ;(this.self as any)?.setPageIndex?.(pageNumber - 1)
  }
}
