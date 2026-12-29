/**
 * Google 地图搜索服务：
 * - 关键词建议：places.AutocompleteService.getPlacePredictions；
 * - 结果为惰性详情：PoiInfo.updatePlaceDetail() 调 PlacesService.getDetails 补全
 *   name/address/坐标（需要构造时传入 map）；
 * - 逆地理不支持厂商直连（Google WebService 需服务端调用），仅 handler/endpoint 两级。
 */
import { MapConfigError } from '../../errors'
import type { ISearchService, SearchCompleteCallback } from '../interface/ISearchService'
import type { SearchServiceOptions } from '../base/SearchServiceBasic'
import SearchServiceBasic from '../base/SearchServiceBasic'
import { PoiInfo } from '../base/PoiInfo'
import { SearchResult } from '../base/SearchResult'
import { getVendorNamespace } from '../vendor-ns'
import type Map from './Map'

export default class SearchService extends SearchServiceBasic implements ISearchService {
  private complete?: (result: SearchResult<PoiInfo>, status: string) => void
  private map?: Map

  constructor(options: SearchServiceOptions = {}) {
    super()
    this.vendorName = 'google'
    this.applyCommonOptions(options)
    const params: Record<string, unknown> = {}
    if (options.error) params.error = this.errorProxy(options.error)
    if (options.location) params.city = options.location
    if (typeof options.autoExtend === 'boolean') params.citylimit = !options.autoExtend
    if (options.complete) this.complete = this.completeProxy(options.complete)
    if (options.map) this.map = options.map as unknown as Map
    this.self = new (getVendorNamespace('google').places.AutocompleteService)(params)
  }

  public completeProxy = (
    fun: (result: SearchResult<PoiInfo>, status: string) => void,
  ) => {
    const getPlaceDetail = (placeId: string) => {
      if (!this.map) {
        return Promise.reject(
          new MapConfigError('[map-core] google updatePlaceDetail requires `map` in SearchService options'),
        )
      }
      return new Promise<PoiInfo>((resolve) => {
        const result = new PoiInfo()
        const service = new (getVendorNamespace('google').places.PlacesService)(
          this.map!.getOrg(),
        )
        service.getDetails(
          {
            placeId,
            fields: ['name', 'geometry', 'formatted_address'],
          },
          (place: any, status: string) => {
            if (status === getVendorNamespace('google').places.PlacesServiceStatus.OK && place) {
              result.type = 'poi'
              result.name = place.name
              result.address = place.formatted_address
              result.latitude = place.geometry.location.lat()
              result.longitude = place.geometry.location.lng()
            }
            resolve(result)
          },
        )
      })
    }

    return (results: any, status: string) => {
      const resultList = new SearchResult<PoiInfo>()
      resultList.list = []
      if (status === getVendorNamespace('google').places.PlacesServiceStatus.OK) {
        resultList.type = 'poi'
        for (const poi of results ?? []) {
          const poiInfo = new PoiInfo()
          poiInfo.type = 'poi'
          poiInfo.name = poi.structured_formatting?.main_text
          poiInfo.address = poi.description || poi.structured_formatting?.main_text
          poiInfo.updatePlaceDetail = async function (this: PoiInfo) {
            const item = await getPlaceDetail(poi.place_id)
            this.name = item.name
            this.address = item.address
            this.latitude = item.latitude
            this.longitude = item.longitude
            return this
          }
          resultList.list.push(poiInfo)
        }
        fun(resultList, 'success')
      } else {
        fun(resultList, 'error')
      }
    }
  }

  public errorProxy = (fun: (result: unknown, status: string) => void) => {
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
    const cb = complete ? this.completeProxy(complete) : this.complete
    this.scheduleSearch(() => {
      ;(this.self as any).getPlacePredictions({ input: keyword }, cb)
    })
  }

  public setPageSize(_pageSize: number): void {
    // Google AutocompleteService 不支持分页容量设置
  }

  public setPageNumber(_pageNumber: number): void {
    // Google AutocompleteService 不支持页码设置
  }
}
