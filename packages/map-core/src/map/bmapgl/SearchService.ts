/**
 * 百度地图 GL 搜索服务：
 * - 关键词建议：BMapGL.LocalSearch（构造时必须传入 map）；
 * - 逆地理厂商直连走 BMapGL.Geocoder（注意百度使用 BD-09 坐标系，
 *   入参 GCJ-02 会先转换，返回值仍以调用方原始经纬度为准）。
 */
import { MapConfigError } from '../../errors'
import type { IGeocoder, ISearchService, SearchCompleteCallback } from '../interface/ISearchService'
import type { SearchServiceOptions } from '../base/SearchServiceBasic'
import SearchServiceBasic from '../base/SearchServiceBasic'
import { PoiInfo } from '../base/PoiInfo'
import { SearchResult } from '../base/SearchResult'
import { getVendorNamespace } from '../vendor-ns'
import { gcj02ToBd09 } from '../base/location'
import type Map from './Map'

export default class SearchService extends SearchServiceBasic implements ISearchService {
  private geo?: any
  private defaultComplete?: SearchCompleteCallback
  private activeComplete?: SearchCompleteCallback

  constructor(options: SearchServiceOptions = {}) {
    super()
    this.vendorName = 'bmapgl'
    this.applyCommonOptions(options)
    if (!options.map) {
      throw new MapConfigError('[map-core] bmapgl SearchService requires `map` in options (BMapGL.LocalSearch)')
    }
    this.defaultComplete = options.complete
    this.activeComplete = options.complete
    const map = options.map as unknown as Map
    this.self = new (getVendorNamespace('bmapgl').LocalSearch)(map.getOrg(), {
      onSearchComplete: this.completeProxy((res, status) => this.activeComplete?.(res, status)),
    })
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
        poiInfo.latitude = poi.point?.lat
        poiInfo.longitude = poi.point?.lng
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
    this.activeComplete = complete ?? this.defaultComplete
    this.scheduleSearch(() => {
      ;(this.self as any).search(keyword, { forceLocal: false })
    })
  }

  protected runVendorDirectGeocoder(
    lng: number,
    lat: number,
    _config: { key: string; url?: string },
  ): Promise<Partial<IGeocoder>> {
    return new Promise((resolve) => {
      const ns = getVendorNamespace('bmapgl')
      // 百度使用 BD-09 坐标系：入参 GCJ-02 先转换
      const [bLng, bLat] = gcj02ToBd09([lng, lat])
      if (!this.geo) this.geo = new ns.Geocoder()
      this.geo.getLocation(new ns.Point(bLng, bLat), (res: any) => {
        const detail = res?.content?.address_detail
        resolve({
          address: res?.address,
          name: res?.content?.poi_desc,
          adcode: detail?.adcode,
          country: detail?.country,
          province: detail?.province,
          city: detail?.city,
        })
      })
    })
  }

  public setPageSize(pageSize: number): void {
    ;(this.self as any).setPageCapacity(pageSize)
  }

  public setPageNumber(pageNumber: number): void {
    ;(this.self as any).setPageIndex(pageNumber - 1)
  }
}
