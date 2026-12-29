/**
 * 百度地图 GL 搜索服务：
 * - 关键词建议：BMapGL.LocalSearch（调用 search() 时若构造传入了 map 则绑定 map，否则传入 location 或城市字符串）；
 * - 搜索结果 POI 坐标自动跟随当前 coordinateType（默认转回 GCJ-02，避免与 Map/Marker 二次偏移；设为 'bd09' 时保持原始 BD-09）；
 * - 逆地理解析：由基类 SearchServiceBasic 统一调度（handler → BMapGL.Geocoder 内置 JSAPI）。
 */
import { MapConfigError } from '../../errors'
import type { ISearchService, SearchCompleteCallback } from '../interface/ISearchService'
import type { SearchServiceOptions } from '../base/SearchServiceBasic'
import SearchServiceBasic from '../base/SearchServiceBasic'
import { PoiInfo } from '../base/PoiInfo'
import { SearchResult } from '../base/SearchResult'
import { getVendorNamespace } from '../vendor-ns'
import { fromVendorNativeCoords } from '../base/vendor-coord'
import type Map from './Map'

export default class SearchService extends SearchServiceBasic implements ISearchService {
  private defaultComplete?: SearchCompleteCallback
  private activeComplete?: SearchCompleteCallback
  private readonly mapOption?: Map
  private readonly locationOption?: string

  constructor(options: SearchServiceOptions = {}) {
    super()
    this.vendorName = 'bmapgl'
    this.applyCommonOptions(options)
    this.defaultComplete = options.complete
    this.activeComplete = options.complete
    this.mapOption = options.map as unknown as Map | undefined
    this.locationOption = options.location
    const LocalSearch = getVendorNamespace('bmapgl').LocalSearch
    if (LocalSearch && (this.mapOption || this.locationOption)) {
      const target = this.mapOption ? this.mapOption.getOrg() : this.locationOption
      this.self = new LocalSearch(target, {
        onSearchComplete: this.completeProxy((res, status) => this.activeComplete?.(res, status)),
      })
    }
  }

  private ensureLocalSearch(): any {
    if (this.self) return this.self
    if (!this.mapOption && !this.locationOption) {
      throw new MapConfigError(
        '[map-core] bmapgl SearchService.search() requires `map` or `location` in options (BMapGL.LocalSearch)',
      )
    }
    const LocalSearch = getVendorNamespace('bmapgl').LocalSearch
    const target = this.mapOption ? this.mapOption.getOrg() : this.locationOption
    this.self = new LocalSearch(target, {
      onSearchComplete: this.completeProxy((res, status) => this.activeComplete?.(res, status)),
    })
    return this.self
  }

  public completeProxy = (
    fun: (result: SearchResult<PoiInfo>, status: string) => void,
  ) => {
    return (results: any) => {
      const resultList = new SearchResult<PoiInfo>()
      resultList.list = []
      resultList.type = 'poi'
      const count = results?.getCurrentNumPois?.() ?? 0
      for (let i = 0; i < count; i++) {
        const poi = results.getPoi(i)
        const poiInfo = new PoiInfo()
        poiInfo.type = 'poi'
        poiInfo.name = poi.title
        poiInfo.address = poi.address || poi.title
        if (typeof poi.city === 'string') poiInfo.city = poi.city
        if (poi.point && typeof poi.point.lng === 'number' && typeof poi.point.lat === 'number') {
          const [lng, lat] = fromVendorNativeCoords(
            'bmapgl',
            poi.point.lng,
            poi.point.lat,
            this.coordinateType,
          )
          poiInfo.longitude = lng
          poiInfo.latitude = lat
        }
        resultList.list.push(poiInfo)
      }
      fun(resultList, 'success')
    }
  }

  public search(keyword: string, complete?: SearchCompleteCallback): void {
    this.keyword = keyword
    if (!keyword) {
      this.cancelPendingSearch()
      return
    }
    const localSearch = this.ensureLocalSearch()
    this.activeComplete = complete ?? this.defaultComplete
    this.scheduleSearch(() => {
      localSearch.search(keyword, { forceLocal: false })
    })
  }

  public setPageSize(pageSize: number): void {
    this.ensureLocalSearch().setPageCapacity?.(pageSize)
  }

  public setPageNumber(pageNumber: number): void {
    this.ensureLocalSearch().setPageIndex?.(pageNumber - 1)
  }
}
