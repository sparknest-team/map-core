/**
 * 高德搜索服务：
 * - 关键词建议：AMap.AutoComplete（随 SDK 插件加载）；
 * - 逆地理三级策略中，厂商直连走高德 REST regeo（output=json，Web 服务 key）。
 */
import { MapConfigError, MapError } from '../../errors'
import type { IGeocoder, ISearchService, SearchCompleteCallback } from '../interface/ISearchService'
import type { SearchServiceOptions } from '../base/SearchServiceBasic'
import SearchServiceBasic from '../base/SearchServiceBasic'
import { PoiInfo } from '../base/PoiInfo'
import { SearchResult } from '../base/SearchResult'
import { getVendorNamespace } from '../vendor-ns'

const AMAP_REGEO_URL = 'https://restapi.amap.com/v3/geocode/regeo'

export default class SearchService extends SearchServiceBasic implements ISearchService {
  /** 厂商回调签名：(status, results)，与公开 complete 的 (result, status) 相反 */
  private vendorComplete?: (status: string, results: any) => void

  constructor(options: SearchServiceOptions = {}) {
    super()
    this.vendorName = 'amap'
    this.applyCommonOptions(options)
    const AutoComplete = getVendorNamespace('amap').AutoComplete
    if (!AutoComplete) {
      throw new MapError(
        '[map-core] amap AutoComplete plugin is not loaded; ensure "AutoComplete" is included in config.plugins',
      )
    }
    const params: Record<string, unknown> = {}
    if (options.location) params.city = options.location
    if (typeof options.autoExtend === 'boolean') params.citylimit = !options.autoExtend
    if (options.complete) this.vendorComplete = this.completeProxy(options.complete)
    this.self = new AutoComplete(params)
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
          poiInfo.address = poi.address || poi.name
          poiInfo.latitude = poi.location.lat
          poiInfo.longitude = poi.location.lng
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
    const cb = complete ? this.completeProxy(complete) : this.vendorComplete
    this.scheduleSearch(() => {
      ;(this.self as any).search(keyword, cb)
    })
  }

  protected async runVendorDirectGeocoder(
    lng: number,
    lat: number,
    config: { key: string; url?: string },
  ): Promise<Partial<IGeocoder>> {
    if (!this.request) {
      throw new MapConfigError(
        'SearchService requires a RequestAdapter (`request`) when geocoder.vendorDirect is used',
      )
    }
    const body = await this.request.get<any>(config.url ?? AMAP_REGEO_URL, {
      params: {
        output: 'json',
        location: `${lng},${lat}`,
        key: config.key,
      },
    })
    const component = body?.regeocode?.addressComponent
    if (body?.infocode === '10000' && typeof component?.adcode === 'string') {
      // 直辖市/县级市 adcode 前缀 11/12/31/50 时 city 可能为空，回退到省或区
      const city =
        component.city === ''
          ? ['11', '12', '31', '50'].includes(component.adcode.substring(0, 2))
            ? component.province
            : component.district
          : component.city
      const address =
        `${component.province ?? ''}${city ?? ''}${component.district ?? ''}` +
        `${component.streetNumber?.street ?? ''}${component.streetNumber?.number ?? ''}`
      return {
        address,
        name: address,
        adcode: component.adcode,
        country: component.country ?? '',
        province: component.province ?? '',
        city: city ?? '',
      }
    }
    return { address: '', name: '', adcode: '', country: '', province: '', city: '' }
  }

  public setPageSize(pageSize: number): void {
    ;(this.self as any).setPageCapacity(pageSize)
  }

  public setPageNumber(pageNumber: number): void {
    ;(this.self as any).setPageIndex(pageNumber - 1)
  }
}
