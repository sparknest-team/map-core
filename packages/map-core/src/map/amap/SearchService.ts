/**
 * 高德搜索服务：
 * - 关键词建议：AMap.AutoComplete（随 SDK 插件加载）；
 * - 逆地理解析：由基类 SearchServiceBasic 统一调度（handler → AMap.Geocoder 内置 JSAPI）。
 */
import { MapError } from '../../errors'
import type { ISearchService, SearchCompleteCallback } from '../interface/ISearchService'
import type { SearchServiceOptions } from '../base/SearchServiceBasic'
import SearchServiceBasic from '../base/SearchServiceBasic'
import { PoiInfo } from '../base/PoiInfo'
import { SearchResult } from '../base/SearchResult'
import { fromVendorNativeCoords } from '../base/vendor-coord'
import { getVendorNamespace } from '../vendor-ns'

export default class SearchService extends SearchServiceBasic implements ISearchService {
  /** 厂商回调签名：(status, results)，与公开 complete 的 (result, status) 相反 */
  private vendorComplete?: (status: string, results: any) => void
  private readonly initOptions: SearchServiceOptions

  constructor(options: SearchServiceOptions = {}) {
    super()
    this.vendorName = 'amap'
    this.initOptions = options
    this.applyCommonOptions(options)
    if (options.complete) this.vendorComplete = this.completeProxy(options.complete)
    const AutoComplete = getVendorNamespace('amap').AutoComplete
    if (AutoComplete) {
      const params: Record<string, unknown> = {}
      if (options.location) params.city = options.location
      if (typeof options.autoExtend === 'boolean') params.citylimit = !options.autoExtend
      this.self = new AutoComplete(params)
    }
  }

  private ensureAutoComplete(): any {
    if (this.self) return this.self
    const AutoComplete = getVendorNamespace('amap').AutoComplete
    if (!AutoComplete) {
      throw new MapError(
        '[map-core] amap AutoComplete plugin is not loaded; ensure "AutoComplete" is included in config.plugins',
      )
    }
    const params: Record<string, unknown> = {}
    if (this.initOptions.location) params.city = this.initOptions.location
    if (typeof this.initOptions.autoExtend === 'boolean') params.citylimit = !this.initOptions.autoExtend
    this.self = new AutoComplete(params)
    return this.self
  }

  public completeProxy = (
    fun: (result: SearchResult<PoiInfo>, status: string) => void,
  ): ((status: string, results: any) => void) => {
    return (status: string, results: any) => {
      const resultList = new SearchResult<PoiInfo>()
      resultList.list = []
      resultList.type = 'poi'
      if (status === 'complete' && Array.isArray(results?.tips)) {
        for (const poi of results.tips) {
          // 无坐标的建议项（行政区划名、线路等）无法定位，跳过
          if (!poi?.location?.lat || !poi?.location?.lng) continue
          const poiInfo = new PoiInfo()
          poiInfo.type = 'poi'
          poiInfo.name = poi.name
          poiInfo.address =
            (typeof poi.address === 'string' && poi.address) ||
            (typeof poi.district === 'string' && poi.district) ||
            poi.name
          if (typeof poi.adcode === 'string') poiInfo.adcode = poi.adcode
          const [lng, lat] = fromVendorNativeCoords(
            'amap',
            poi.location.lng,
            poi.location.lat,
            this.coordinateType,
          )
          poiInfo.latitude = lat
          poiInfo.longitude = lng
          resultList.list.push(poiInfo)
        }
        fun(resultList, 'success')
      } else {
        fun(resultList, 'error')
      }
    }
  }

  public search(keyword: string, complete?: SearchCompleteCallback): void {
    this.keyword = keyword
    if (!keyword) {
      this.cancelPendingSearch()
      return
    }
    const autoComplete = this.ensureAutoComplete()
    const cb = complete ? this.completeProxy(complete) : this.vendorComplete
    this.scheduleSearch(() => {
      autoComplete.search(keyword, cb)
    })
  }

  public setPageSize(pageSize: number): void {
    this.ensureAutoComplete().setPageCapacity?.(pageSize)
  }

  public setPageNumber(pageNumber: number): void {
    this.ensureAutoComplete().setPageIndex?.(pageNumber - 1)
  }
}
