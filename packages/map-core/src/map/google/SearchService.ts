/**
 * Google 地图搜索服务：
 * - 关键词建议：places.AutocompleteService.getPlacePredictions；
 * - 结果为惰性详情：PoiInfo.updatePlaceDetail() 调 PlacesService.getDetails 补全
 *   name/address/坐标（需要构造时传入 map，否则自动使用离屏 div 容器）；
 * - 逆地理解析：由基类 SearchServiceBasic 统一调度（handler → google.maps.Geocoder 内置 JSAPI，支持全球解析与 ISO countryCode）。
 */
import { MapError } from '../../errors'
import type { ISearchService, SearchCompleteCallback } from '../interface/ISearchService'
import type { SearchServiceOptions } from '../base/SearchServiceBasic'
import SearchServiceBasic from '../base/SearchServiceBasic'
import { PoiInfo } from '../base/PoiInfo'
import { SearchResult } from '../base/SearchResult'
import { fromVendorNativeCoords } from '../base/vendor-coord'
import { getVendorNamespace } from '../vendor-ns'
import type Map from './Map'

export default class SearchService extends SearchServiceBasic implements ISearchService {
  private complete?: (result: SearchResult<PoiInfo>, status: string) => void
  private map?: Map

  constructor(options: SearchServiceOptions = {}) {
    super()
    this.vendorName = 'google'
    this.applyCommonOptions(options)
    if (options.complete) this.complete = this.completeProxy(options.complete)
    if (options.map) this.map = options.map as unknown as Map
    const AutocompleteCtor = getVendorNamespace('google').places?.AutocompleteService
    if (AutocompleteCtor) {
      this.self = new AutocompleteCtor()
    }
  }

  private ensureAutocomplete(): any {
    if (this.self) return this.self
    const AutocompleteCtor = getVendorNamespace('google').places?.AutocompleteService
    if (!AutocompleteCtor) {
      throw new MapError('[map-core] google.maps.places.AutocompleteService is unavailable')
    }
    this.self = new AutocompleteCtor()
    return this.self
  }

  public completeProxy = (
    fun: (result: SearchResult<PoiInfo>, status: string) => void,
  ) => {
    const getPlaceDetail = (placeId: string) => {
      const container =
        this.map?.getOrg() ??
        (typeof document !== 'undefined' ? document.createElement('div') : undefined)
      if (!container) {
        return Promise.reject(
          new MapError('[map-core] google updatePlaceDetail requires `map` or a browser DOM environment'),
        )
      }
      return new Promise<PoiInfo>((resolve) => {
        const result = new PoiInfo()
        const ns = getVendorNamespace('google')
        const service = new ns.places.PlacesService(container)
        service.getDetails(
          {
            placeId,
            fields: ['name', 'geometry', 'formatted_address', 'address_components'],
          },
          (place: any, status: string) => {
            if (status === ns.places.PlacesServiceStatus.OK && place) {
              result.type = 'poi'
              result.name = place.name
              result.address = place.formatted_address
              const rawLat = place.geometry?.location?.lat?.()
              const rawLng = place.geometry?.location?.lng?.()
              if (typeof rawLng === 'number' && typeof rawLat === 'number') {
                const [lng, lat] = fromVendorNativeCoords('google', rawLng, rawLat, this.coordinateType)
                result.longitude = lng
                result.latitude = lat
              }
              const comps: any[] = place.address_components ?? []
              const countryComp = comps.find((c) => c?.types?.includes('country'))
              const cityComp =
                comps.find((c) => c?.types?.includes('locality')) ??
                comps.find((c) => c?.types?.includes('administrative_area_level_1'))
              if (countryComp?.short_name) result.countryCode = countryComp.short_name
              if (cityComp?.long_name) result.city = cityComp.long_name
            }
            resolve(result)
          },
        )
      })
    }

    return (results: any, status: string) => {
      const resultList = new SearchResult<PoiInfo>()
      resultList.list = []
      const okStatus = getVendorNamespace('google').places?.PlacesServiceStatus?.OK ?? 'OK'
      if (status === okStatus) {
        resultList.type = 'poi'
        for (const poi of results ?? []) {
          const poiInfo = new PoiInfo()
          poiInfo.type = 'poi'
          poiInfo.placeId = poi.place_id
          poiInfo.name = poi.structured_formatting?.main_text || poi.description
          poiInfo.address = poi.description || poi.structured_formatting?.main_text
          poiInfo.updatePlaceDetail = async function (this: PoiInfo) {
            const item = await getPlaceDetail(poi.place_id)
            if (item.name) this.name = item.name
            if (item.address) this.address = item.address
            if (item.latitude !== undefined) this.latitude = item.latitude
            if (item.longitude !== undefined) this.longitude = item.longitude
            if (item.countryCode) this.countryCode = item.countryCode
            if (item.city) this.city = item.city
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

  public search(keyword: string, complete?: SearchCompleteCallback): void {
    this.keyword = keyword
    if (!keyword) {
      this.cancelPendingSearch()
      return
    }
    const service = this.ensureAutocomplete()
    const cb = complete ? this.completeProxy(complete) : this.complete
    this.scheduleSearch(() => {
      service.getPlacePredictions({ input: keyword }, cb)
    })
  }

  public setPageSize(_pageSize: number): void {}

  public setPageNumber(_pageNumber: number): void {}
}
