/**
 * 腾讯地图搜索服务：
 * - 关键词建议：qq.maps.SearchService（complete 回调，含 CITY_LIST 城市列表自动收敛）；
 * - 逆地理厂商直连走腾讯 WebService geocoder（JSONP，要求 RequestAdapter.jsonp）。
 */
import { MapConfigError } from '../../errors'
import type { IGeocoder, ISearchService, SearchCompleteCallback } from '../interface/ISearchService'
import type { SearchServiceOptions } from '../base/SearchServiceBasic'
import SearchServiceBasic from '../base/SearchServiceBasic'
import { PoiInfo } from '../base/PoiInfo'
import { SearchResult } from '../base/SearchResult'
import { getVendorNamespace } from '../vendor-ns'

const QQ_REGEO_URL = 'https://apis.map.qq.com/ws/geocoder/v1/'

export default class SearchService extends SearchServiceBasic implements ISearchService {
  private defaultComplete?: SearchCompleteCallback
  private activeComplete?: SearchCompleteCallback

  constructor(options: SearchServiceOptions = {}) {
    super()
    this.vendorName = 'qqmap'
    this.applyCommonOptions(options)
    this.defaultComplete = options.complete
    this.activeComplete = options.complete
    const params: Record<string, unknown> = {
      complete: this.completeProxy((res, status) => this.activeComplete?.(res, status)),
    }
    if (options.error) params.error = this.errorProxy(options.error)
    if (options.location) params.location = options.location
    if (typeof options.autoExtend === 'boolean') params.autoExtend = options.autoExtend
    this.self = new (getVendorNamespace('qqmap').SearchService)(params)
  }

  public completeProxy = (
    fun: (result: SearchResult<PoiInfo>, status: string) => void,
  ) => {
    return (results: any) => {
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
        poiInfo.latitude = poi.latLng?.lat
        poiInfo.longitude = poi.latLng?.lng
        resultList.list.push(poiInfo)
      }
      fun(resultList, 'success')
    }
  }

  public errorProxy = (
    fun: (result: unknown, status: string) => void,
  ) => {
    return (results: unknown) => {
      fun(results, 'error')
    }
  }

  public search(keyword: string, complete?: SearchCompleteCallback): void {
    this.keyword = keyword
    if (!keyword) {
      this.cancelPendingSearch()
      return
    }
    this.activeComplete = complete ?? this.defaultComplete
    this.scheduleSearch(() => {
      ;(this.self as any).search(keyword)
    })
  }

  protected async runVendorDirectGeocoder(
    lng: number,
    lat: number,
    config: { key: string; url?: string },
  ): Promise<Partial<IGeocoder>> {
    if (!this.request?.jsonp) {
      throw new MapConfigError(
        'qqmap vendor-direct geocoder requires RequestAdapter.jsonp (e.g. fetchRequestAdapter)',
      )
    }
    const body = await this.request.jsonp<any>(config.url ?? QQ_REGEO_URL, {
      params: {
        location: `${lat},${lng}`,
        output: 'jsonp',
        key: config.key,
      },
    })
    const result = body?.result
    return {
      address: result?.address,
      name: result?.address,
      adcode: result?.ad_info?.adcode,
      country: result?.address_component?.nation,
      province: result?.address_component?.province,
      city: result?.address_component?.city,
    }
  }

  public setPageSize(pageSize: number): void {
    ;(this.self as any).setPageCapacity(pageSize)
  }

  public setPageNumber(pageNumber: number): void {
    ;(this.self as any).setPageIndex(pageNumber - 1)
  }
}
